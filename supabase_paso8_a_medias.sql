-- Elegible · Paso 8: contactos que dejaron sus datos y no terminaron, para el panel (solo administrador).
alter table public.contactos_parciales add column contactado_en timestamptz;

-- Uno por celular y prueba (el más reciente), sin quienes ya terminaron ese diagnóstico ni quienes ya tienen un plan activo.
create or replace function public.admin_contactos_a_medias()
returns table (id uuid, creado timestamptz, convocatoria_id text, nombre text, acudiente text, whatsapp text, cargo text,
  numero_convocatoria text, calendario text, puntaje smallint, acepta_whatsapp boolean, contactado_en timestamptz, codigo text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'Solo para administradores'; end if;
  return query
  select u.* from (
    select distinct on (c.whatsapp, c.convocatoria_id) c.id, c.creado, c.convocatoria_id, c.nombre, c.acudiente, c.whatsapp, c.cargo,
      c.numero_convocatoria, c.calendario, c.puntaje, c.acepta_whatsapp,
      (select max(k.contactado_en) from contactos_parciales k where k.whatsapp = c.whatsapp and k.convocatoria_id = c.convocatoria_id),
      case when c.convocatoria_id = 'procuraduria' then (select p.codigo from diagnosticos_parciales p where lower(p.correo) = lower(c.correo) order by p.creado desc limit 1) end
    from contactos_parciales c
    where c.creado > now() - interval '60 days'
      and not exists (select 1 from diagnosticos d where d.convocatoria_id = c.convocatoria_id
        and (right(regexp_replace(coalesce(d.whatsapp, ''), '\D', '', 'g'), 10) = right(c.whatsapp, 10) or lower(d.correo) = lower(c.correo)))
      and not exists (select 1 from suscripciones s join perfiles f on f.id = s.user_id where s.estado = 'activa' and s.convocatoria_id = c.convocatoria_id
        and (right(regexp_replace(coalesce(f.whatsapp, ''), '\D', '', 'g'), 10) = right(c.whatsapp, 10) or lower(f.correo) = lower(c.correo)))
    order by c.whatsapp, c.convocatoria_id, c.creado desc) u
  order by 2;
end $$;

create or replace function public.admin_marcar_a_medias(p_id uuid, p_contactado boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'Solo para administradores'; end if;
  update contactos_parciales c set contactado_en = case when p_contactado then now() end
   from contactos_parciales b where b.id = p_id and c.whatsapp = b.whatsapp and c.convocatoria_id = b.convocatoria_id;
end $$;

revoke all on function public.admin_contactos_a_medias(), public.admin_marcar_a_medias(uuid, boolean) from public, anon;
grant execute on function public.admin_contactos_a_medias(), public.admin_marcar_a_medias(uuid, boolean) to authenticated;
