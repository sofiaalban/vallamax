-- Vallamax 3/4: automatic reminders.
-- private.v_fuentes lists everything that should have a reminder right now. The refresh function
-- compares it with the table: creates what is missing, moves what changed, closes what was solved.
-- Because the result only depends on the data, running it twice is harmless.

create function private.pesos(v numeric) returns text
language sql immutable set search_path = '' as $$
  select '$' || replace(to_char(v, 'FM999,999,999,990'), ',', '.')
$$;

create view private.v_fuentes as
-- 1. General payment control: one per month, on the configured day
select 'control_pagos'::public.tipo_recordatorio as tipo, 'control:' || to_char(f, 'YYYY-MM') as origen,
       'Control general de pagos' as titulo, 'Revisar cartera, cuentas por pagar e impuestos del mes.' as notas,
       f as fecha_objetivo, '/' as enlace
from (select case when d >= private.hoy() then d else (d + interval '1 month')::date end as f
      from (select date_trunc('month', private.hoy()::timestamp)::date + dia_control_pagos - 1 as d
            from public.configuracion where id = 1) x) y
union all
-- 2. Supplier payments
select 'pago_proveedor', 'cuentas_por_pagar:' || id, 'Pagar a ' || proveedor || ': ' || concepto,
       'Saldo ' || private.pesos(saldo) || case when numero_factura <> '' then '. Factura ' || numero_factura else '' end,
       fecha_vencimiento, '/cuentas-por-pagar/' || id
from public.v_cuentas_por_pagar where estado <> 'pagada'
union all
-- 3. Invoices to issue
select 'emitir_factura', 'emitir:' || id, 'Emitir factura a ' || cliente,
       'Valor ' || private.pesos(total) || coalesce('. Contrato ' || contrato || ', periodo ' || periodo_num, ''),
       fecha_emision, '/facturas/' || id
from public.v_facturas where estado = 'programada' and total > 0
union all
-- 4. Contracts about to end
select 'vencimiento_contrato', 'contratos:' || id, 'Vence contrato ' || numero || ' de ' || cliente,
       'Vallas: ' || coalesce(vallas, ''), fecha_fin, '/contratos/' || id
from public.v_contratos where estado in ('programado', 'vigente', 'por_vencer')
union all
-- 5. Customer collections
select 'cobro_factura', 'facturas:' || id, 'Cobrar ' || numero || ' a ' || cliente,
       'Saldo ' || private.pesos(saldo), fecha_vencimiento, '/facturas/' || id
from public.v_facturas where estado in ('pendiente', 'parcial', 'vencida')
union all
-- 6 and 10. Taxes: first ask for the settlement, then pay it
select case estado when 'calculada' then 'solicitud_liquidacion' else 'impuesto_municipal' end::public.tipo_recordatorio,
       'liquidaciones:' || id,
       case estado when 'calculada' then 'Solicitar liquidación: ' else 'Pagar: ' end || tipo || ' ' || periodo,
       'Valor ' || private.pesos(valor), fecha_limite, '/impuestos/' || id
from public.v_liquidaciones where estado <> 'pagada'
union all
-- 11. Certificate of a tax already paid
select 'certificado_pago', 'certificado:' || id, 'Solicitar certificado de pago: ' || tipo || ' ' || periodo,
       case when referencia <> '' then 'Referencia de pago ' || referencia else '' end, certificado_fecha, '/impuestos/' || id
from public.v_liquidaciones where estado = 'pagada' and certificado = 'por_solicitar'
union all
-- 6 (vehicles), 7, 8 and 9
select d.tipo::public.tipo_recordatorio, 'vehiculos:' || v.id, d.titulo || ' de ' || v.placa,
       btrim(v.marca || ' ' || v.modelo), d.fecha, '/vehiculos/' || v.id
from public.vehiculos v
cross join lateral (values
  ('impuesto_municipal', 'Pagar impuesto vehicular', v.impuesto_vence),
  ('soat', 'Renovar SOAT', v.soat_vence),
  ('seguro_vehicular', case v.seguro_tipo when 'terceros' then 'Renovar seguro a terceros' else 'Renovar seguro todo riesgo' end, v.seguro_vence),
  ('tecnomecanica', 'Revisión técnico-mecánica', v.tecnomecanica_vence)) d(tipo, titulo, fecha)
where v.activo and d.fecha is not null;

-- Any change a person would notice queues the event for Google again.
create function private.marcar_sync() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.tipo, new.titulo, new.notas, new.fecha_objetivo, new.estado)
     is distinct from (old.tipo, old.titulo, old.notas, old.fecha_objetivo, old.estado) then
    new.sync_estado := 'pendiente';
    new.sync_intentos := 0;
    new.sync_proximo := now();
    new.sync_error := null;
  end if;
  return new;
end $$;
create trigger marcar_sync before update on public.recordatorios
  for each row execute function private.marcar_sync();

create function public.refrescar_recordatorios() returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Called by signed-in staff and, without a user, by the daily job (secret key).
  if private.rol() is null and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Tu rol no permite hacer esta operación.' using errcode = '42501';
  end if;

  insert into public.recordatorios as r (tipo, origen, titulo, notas, fecha_objetivo, enlace, created_by)
  select tipo, origen, titulo, notas, fecha_objetivo, enlace, null from private.v_fuentes
  on conflict (tipo, origen) do update
    set titulo = excluded.titulo, notas = excluded.notas, fecha_objetivo = excluded.fecha_objetivo,
        -- Reopen if it came back (a payment was deleted) or if the date moved.
        estado = case when r.estado = 'resuelto' or r.fecha_objetivo <> excluded.fecha_objetivo
                      then 'pendiente' else r.estado end
    where (r.titulo, r.notas, r.fecha_objetivo) is distinct from (excluded.titulo, excluded.notas, excluded.fecha_objetivo)
       or r.estado = 'resuelto';

  update public.recordatorios r set estado = 'resuelto'
   where r.origen is not null and r.estado = 'pendiente'
     and not exists (select 1 from private.v_fuentes f where f.tipo = r.tipo and f.origen = r.origen);
end $$;
