-- =====================================================================
-- Elegible · Paso 6: sección Ventas del panel (solo lectura, solo administradores)
-- Una fila por venta. Fuente principal: pagos aprobados de clientes_whatsapp.
-- Suma además los planes activados a mano en la app que no vienen de WhatsApp.
-- No cuenta cuentas de prueba ni de administrador.
-- =====================================================================
create or replace function public.admin_ventas()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.es_admin() then raise exception 'No autorizado'; end if;
  with cli as (
    select c.*, case when c.whatsapp ~ '^[0-9]+$' then right(c.whatsapp, 10) end as num10
      from public.clientes_whatsapp c
  ), usuario as (   -- cuenta de la app de cada cliente que pagó
    select c.id as cliente_id, u.id as user_id, u.es_prueba, u.rol
      from cli c
      left join lateral (
        select p.id, p.es_prueba, p.rol from public.perfiles p
         where p.id = (select a.user_id from public.activaciones_pendientes a where a.cliente_id = c.id)
            or lower(btrim(p.correo)) = lower(btrim(c.correo))
            or right(regexp_replace(p.whatsapp, '\D', '', 'g'), 10) = c.num10
         order by (p.id = (select a.user_id from public.activaciones_pendientes a where a.cliente_id = c.id)) desc nulls last,
                  (lower(btrim(p.correo)) = lower(btrim(c.correo))) desc nulls last
         limit 1) u on true
     where c.pago_aprobado_en is not null
  ), por_whatsapp as (
    select c.nombre, c.whatsapp, coalesce(c.convocatoria_id, 'procuraduria') as conv, c.pago_aprobado_en as fecha, u.user_id,
           coalesce((select sum(w.monto_centavos) from public.pagos_wompi w where w.cliente_id = c.id and w.estado = 'APPROVED' and w.firma_valida),
                    (select sum(m.monto_centavos) from public.pagos_correo m where m.cliente_id = c.id and m.activado_en is not null)) as monto
      from cli c join usuario u on u.cliente_id = c.id
     where not coalesce(u.es_prueba, false) and coalesce(u.rol, '') <> 'admin'
  ), por_app as (   -- primera activación de cada persona y concurso
    select distinct on (a.user_id, a.convocatoria_id)
           p.nombre, p.whatsapp, a.convocatoria_id as conv, a.creado as fecha, a.user_id, null::numeric as monto
      from public.activaciones_manuales a join public.perfiles p on p.id = a.user_id
     where not p.es_prueba and p.rol <> 'admin'
       and not exists (select 1 from por_whatsapp x where x.user_id = a.user_id and x.conv = a.convocatoria_id)
     order by a.user_id, a.convocatoria_id, a.creado
  ), todas as (select * from por_whatsapp union all select * from por_app
  ), ventas as (
    select t.*, (t.monto is null) as estimado,
           coalesce(t.monto, case when t.conv = 'icfes-saber11' then 5900000
             else public._config_pago_en('precio_centavos', (t.fecha at time zone 'America/Bogota')::date)::numeric end) / 100 as valor,
           exists (select 1 from public.suscripciones s where s.user_id = t.user_id and s.convocatoria_id = t.conv and s.estado = 'activa') as con_acceso
      from todas t
  ), revisar as (
    select pagado_en as fecha, monto_centavos / 100 as valor, transaccion_id as tx, estado as motivo
      from public.pagos_correo where activado_en is null and estado not in ('prueba', 'activado')
    union all
    select w.recibido, w.monto_centavos / 100, w.transaccion_id, 'sin_cliente' from public.pagos_wompi w
     where w.estado = 'APPROVED' and w.firma_valida
       and not exists (select 1 from public.clientes_whatsapp c where c.id = w.cliente_id and c.pago_aprobado_en is not null)
       and not exists (select 1 from public.pagos_correo m where m.transaccion_id = w.transaccion_id)
  )
  select jsonb_build_object(
    'hoy', (now() at time zone 'America/Bogota')::date,
    'precio', public._config_pago('precio_centavos')::numeric / 100,
    'ventas', coalesce((select jsonb_agg(jsonb_build_object('nombre', nombre, 'whatsapp', whatsapp, 'conv', conv, 'fecha', fecha,
                'valor', valor, 'estimado', estimado, 'con_acceso', con_acceso) order by fecha desc) from ventas), '[]'::jsonb),
    'revisar', coalesce((select jsonb_agg(to_jsonb(r) order by fecha desc) from revisar r), '[]'::jsonb)
  ) into v;
  return v;
end $$;

revoke execute on function public.admin_ventas() from public, anon;
grant execute on function public.admin_ventas() to authenticated;
