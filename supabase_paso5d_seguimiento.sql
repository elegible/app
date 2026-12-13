-- =====================================================================
-- Elegible · Paso 5d: seguimiento de diagnósticos en el panel
-- Permite que un administrador marque (o desmarque) un lead como contactado.
-- Ejecutar una vez en el SQL Editor de Supabase
-- =====================================================================

create or replace function public.admin_marcar_contactado(p_id uuid, p_contactado boolean default true)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare v_fecha timestamptz;
begin
  if not es_admin() then raise exception 'No autorizado'; end if;
  update diagnosticos
     set contactado_en = case when p_contactado then now() else null end
   where id = p_id
  returning contactado_en into v_fecha;
  if not found then raise exception 'No existe ese diagnóstico'; end if;
  return v_fecha;
end $$;

revoke execute on function public.admin_marcar_contactado(uuid, boolean) from public, anon;
grant execute on function public.admin_marcar_contactado(uuid, boolean) to authenticated;
