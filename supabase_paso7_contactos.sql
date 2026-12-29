-- Elegible · Paso 7: contacto de quien deja sus datos tras las primeras preguntas, aunque no termine el diagnóstico.
-- La página solo puede insertar; leer, solo el administrador.
create table public.contactos_parciales (
  id                  uuid primary key default gen_random_uuid(),
  creado              timestamptz not null default now(),
  convocatoria_id     text not null references public.convocatorias(id),
  nombre              text not null check (char_length(nombre) between 1 and 80),
  acudiente           text check (char_length(acudiente) <= 80),
  whatsapp            text not null check (whatsapp ~ '^573[0-9]{9}$'),
  correo              text not null check (char_length(correo) <= 150 and correo ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  cargo               text check (char_length(cargo) <= 160),
  numero_convocatoria text check (numero_convocatoria ~ '^[0-9]{1,3}$'),
  calendario          text check (calendario in ('A','B')),
  puntaje             smallint check (puntaje between 0 and 100),
  acepta_datos        boolean not null check (acepta_datos),
  acepta_whatsapp     boolean not null default false,
  src                 text check (char_length(src) <= 40)
);
alter table public.contactos_parciales enable row level security;
revoke all on public.contactos_parciales from anon, authenticated;
grant insert on public.contactos_parciales to anon, authenticated;
grant select on public.contactos_parciales to authenticated;
create policy "insertar contacto desde la pagina" on public.contactos_parciales for insert to anon, authenticated with check (acepta_datos);
create policy "admin lee contactos" on public.contactos_parciales for select to authenticated using (es_admin());
