-- =====================================================================
-- Elegible · Paso 5c: el panel de leads dentro de la app
-- Permite que las cuentas con rol admin lean diagnósticos y eventos.
-- Ejecutar una vez en el SQL Editor de Supabase
-- =====================================================================

create policy "admin lee diagnosticos" on diagnosticos
  for select to authenticated using (public.es_admin());
grant select on diagnosticos to authenticated;

create policy "admin lee eventos" on eventos
  for select to authenticated using (public.es_admin());
grant select on eventos to authenticated;

-- Por si acaso: tu cuenta como administradora
update perfiles set rol = 'admin' where lower(correo) = 'amontealegrer@gmail.com';
