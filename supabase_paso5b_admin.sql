-- =====================================================================
-- Elegible · Paso 5b: activación manual de planes (pantalla de administrador)
-- Ejecutar una vez en el SQL Editor de Supabase
-- =====================================================================

-- 1. Registro de cada activación manual (auditoría)
create table activaciones_manuales (
  id               bigint generated always as identity primary key,
  user_id          uuid not null references perfiles(id) on delete cascade,
  convocatoria_id  text not null references convocatorias(id),
  plan             text not null,
  vence            date not null,
  referencia_pago  text,
  admin_id         uuid not null references perfiles(id),
  creado           timestamptz not null default now()
);
alter table activaciones_manuales enable row level security;   -- sin políticas: solo se usa desde las funciones
revoke all on activaciones_manuales from anon, authenticated;

-- 2. ¿El usuario actual es administrador?
create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select rol = 'admin' from perfiles where id = auth.uid()), false);
$$;

-- 3. Activar (o renovar) un plan por correo
create or replace function public.admin_activar(
  p_correo text, p_convocatoria text, p_plan text, p_vence date, p_referencia text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_nombre text;
begin
  if not es_admin() then raise exception 'No autorizado'; end if;
  if p_plan not in ('fundador', 'basico', 'premium') then raise exception 'Plan no válido'; end if;
  if p_vence <= current_date then raise exception 'La fecha de vencimiento debe ser futura'; end if;

  select id, nombre into v_user, v_nombre from perfiles where lower(correo) = lower(trim(p_correo));
  if v_user is null then
    raise exception 'No existe una cuenta con ese correo. Pídele que entre primero a la app con ese correo.';
  end if;

  insert into suscripciones (user_id, convocatoria_id, plan, estado, inicia, vence)
  values (v_user, p_convocatoria, p_plan, 'activa', current_date, p_vence)
  on conflict (user_id, convocatoria_id)
  do update set plan = excluded.plan, estado = 'activa', vence = excluded.vence;

  insert into activaciones_manuales (user_id, convocatoria_id, plan, vence, referencia_pago, admin_id)
  values (v_user, p_convocatoria, p_plan, p_vence, nullif(trim(p_referencia), ''), auth.uid());

  return coalesce(v_nombre, p_correo);
end $$;

-- 4. Últimas activaciones, para la lista de la pantalla
create or replace function public.admin_ultimas()
returns table (nombre text, correo text, whatsapp text, convocatoria_id text, plan text, vence date, referencia_pago text, creado timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'No autorizado'; end if;
  return query
    select p.nombre, p.correo, p.whatsapp, a.convocatoria_id, a.plan, a.vence, a.referencia_pago, a.creado
      from activaciones_manuales a join perfiles p on p.id = a.user_id
     order by a.creado desc limit 30;
end $$;

revoke execute on function public.es_admin(), public.admin_activar(text, text, text, date, text), public.admin_ultimas() from public, anon;
grant execute on function public.es_admin(), public.admin_activar(text, text, text, date, text), public.admin_ultimas() to authenticated;

-- 5. Tu cuenta como administrador (el correo con el que entras a la app)
update perfiles set rol = 'admin' where lower(correo) = 'amontealegrer@gmail.com';
