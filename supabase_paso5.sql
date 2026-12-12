-- =====================================================================
-- Elegible · Paso 5: perfiles, suscripciones y vínculo con el diagnóstico
-- Ejecutar una vez en el SQL Editor de Supabase
-- =====================================================================

-- 1. Perfiles (uno por usuario de Supabase Auth)
create table perfiles (
  id               uuid primary key references auth.users(id) on delete cascade,
  nombre           text check (char_length(nombre) <= 120),
  whatsapp         text check (char_length(whatsapp) <= 20),
  correo           text,
  rol              text not null default 'estudiante',   -- estudiante | revisor | admin
  minutos_diarios  int not null default 30 check (minutos_diarios between 10 and 240),
  acepta_datos     boolean not null default false,
  acepta_whatsapp  boolean not null default false,
  creado           timestamptz not null default now()
);

-- Crea el perfil automáticamente cuando alguien se registra
create or replace function public.crear_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into perfiles (id, correo) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end $$;

create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_perfil();

alter table perfiles enable row level security;
create policy "ver mi perfil" on perfiles for select to authenticated using (id = auth.uid());
create policy "editar mi perfil" on perfiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- El usuario solo puede cambiar estas columnas (nunca su rol)
revoke all on perfiles from anon, authenticated;
grant select on perfiles to authenticated;
grant update (nombre, whatsapp, minutos_diarios, acepta_datos, acepta_whatsapp) on perfiles to authenticated;

-- 2. Suscripciones (las escribe solo el backend al confirmar el pago)
create table suscripciones (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references perfiles(id) on delete cascade,
  convocatoria_id  text not null references convocatorias(id),
  plan             text not null,                    -- basico | premium
  estado           text not null default 'activa',   -- activa | vencida | cancelada
  inicia           date not null default current_date,
  vence            date not null,
  unique (user_id, convocatoria_id)
);

alter table suscripciones enable row level security;
create policy "ver mis suscripciones" on suscripciones for select to authenticated using (user_id = auth.uid());
revoke all on suscripciones from anon, authenticated;
grant select on suscripciones to authenticated;

-- 3. Vincular el diagnóstico gratis con la cuenta
--    Solo por correo, porque el correo del usuario ya está verificado con el código de acceso.
create or replace function public.vincular_diagnostico()
returns table (convocatoria_id text, puntaje_total numeric, puntaje_por_eje jsonb, creado timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  update diagnosticos d set user_id = auth.uid()
   where d.user_id is null
     and d.correo is not null
     and lower(d.correo) = lower(auth.jwt() ->> 'email');
  return query
    select d.convocatoria_id, d.puntaje_total, d.puntaje_por_eje, d.creado
      from diagnosticos d
     where d.user_id = auth.uid()
     order by d.creado desc
     limit 1;
end $$;

revoke execute on function public.vincular_diagnostico() from public, anon;
grant execute on function public.vincular_diagnostico() to authenticated;
