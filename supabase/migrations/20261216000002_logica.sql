-- Vallamax 2/4: business rules. Operations that touch several tables (quote + lines,
-- contract + rentals + invoices) are functions, so they either complete or leave nothing behind.
--
-- "security definer" functions bypass RLS, so each one starts by checking the caller's role.

-- ───────────── Roles ─────────────
create function private.rol() returns public.rol_usuario
language sql stable security definer set search_path = '' as $$
  select rol from public.perfiles where id = (select auth.uid()) and activo
$$;

create function private.tiene_rol(variadic roles public.rol_usuario[]) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(private.rol() = any (roles), false)
$$;

create function private.exigir_rol(variadic roles public.rol_usuario[]) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not private.tiene_rol(variadic roles) then
    raise exception 'Tu rol no permite hacer esta operación.' using errcode = '42501';
  end if;
end $$;

-- The first user becomes admin. Later users are active only if an admin created them from
-- the app (app_metadata can only be written with the secret key, never by the user).
create function private.crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_primero boolean := not exists (select 1 from public.perfiles);
  v_rol text := new.raw_app_meta_data ->> 'rol';
begin
  insert into public.perfiles (id, email, nombre, rol, activo)
  values (new.id, coalesce(new.email, ''),
          coalesce(new.raw_user_meta_data ->> 'nombre', split_part(coalesce(new.email, ''), '@', 1)),
          case when v_primero then 'admin' else coalesce(v_rol, 'operador') end::public.rol_usuario,
          v_primero or v_rol is not null);
  return new;
end $$;
create trigger crear_perfil after insert on auth.users
  for each row execute function private.crear_perfil();

create function private.proteger_ultimo_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.rol = 'admin' and old.activo and not (new.rol = 'admin' and new.activo)
     and not exists (select 1 from public.perfiles where rol = 'admin' and activo and id <> old.id) then
    raise exception 'Debe quedar al menos un administrador activo.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger proteger_ultimo_admin before update on public.perfiles
  for each row execute function private.proteger_ultimo_admin();

-- ───────────── Utilities ─────────────
create function private.siguiente_numero(p_prefijo text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_anio int := extract(year from private.hoy()); v_num int;
begin
  insert into private.consecutivos as c (prefijo, anio, ultimo) values (p_prefijo, v_anio, 1)
  on conflict (prefijo, anio) do update set ultimo = c.ultimo + 1
  returning ultimo into v_num;
  return format('%s-%s-%s', p_prefijo, v_anio, lpad(v_num::text, 4, '0'));
end $$;

create function private.registrar_estado_valla() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.valla_historial (valla_id, nuevo) values (new.id, new.estado_base);
  elsif new.estado_base <> old.estado_base then
    insert into public.valla_historial (valla_id, anterior, nuevo) values (new.id, old.estado_base, new.estado_base);
  end if;
  return new;
end $$;
create trigger registrar_estado after insert or update on public.vallas
  for each row execute function private.registrar_estado_valla();

-- ───────────── Payments keep "pagado" in step ─────────────
-- The parent row is locked first: two simultaneous payments cannot both fit in one balance.
create function private.aplicar_pago_cliente() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := coalesce(new.factura_id, old.factura_id); v_f public.facturas;
begin
  select * into v_f from public.facturas where id = v_id for update;
  if tg_op <> 'DELETE' and (v_f.emitida_en is null or v_f.anulada_en is not null) then
    raise exception 'Solo se registran abonos en facturas emitidas y vigentes.' using errcode = 'P0001';
  end if;
  update public.facturas
     set pagado = (select coalesce(sum(valor), 0) from public.pagos_clientes where factura_id = v_id)
   where id = v_id;
  return null;
end $$;
create trigger aplicar_pago after insert or update of valor or delete on public.pagos_clientes
  for each row execute function private.aplicar_pago_cliente();

create function private.aplicar_pago_proveedor() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := coalesce(new.cuenta_id, old.cuenta_id);
begin
  perform 1 from public.cuentas_por_pagar where id = v_id for update;
  update public.cuentas_por_pagar
     set pagado = (select coalesce(sum(valor), 0) from public.pagos_proveedores where cuenta_id = v_id)
   where id = v_id;
  return null;
end $$;
create trigger aplicar_pago after insert or update of valor or delete on public.pagos_proveedores
  for each row execute function private.aplicar_pago_proveedor();

-- ───────────── Quotes ─────────────
-- p_items: [{tipo, valla_id, descripcion, cantidad, meses, valor_unitario}]
create function public.guardar_cotizacion(
  p_id uuid, p_cliente_id uuid, p_modalidad public.modalidad_cotizacion, p_fecha date,
  p_valida_hasta date, p_iva_pct numeric, p_condiciones text, p_items jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id; v_estado public.estado_cotizacion; v_sub numeric;
begin
  perform private.exigir_rol('admin', 'operador');
  if coalesce(jsonb_array_length(p_items), 0) = 0 then
    raise exception 'Agrega al menos una línea a la cotización.' using errcode = 'P0001';
  end if;

  if v_id is null then
    insert into public.cotizaciones (numero, cliente_id, modalidad, fecha, valida_hasta, iva_pct, condiciones)
    values (private.siguiente_numero('COT'), p_cliente_id, p_modalidad, p_fecha, p_valida_hasta, p_iva_pct, coalesce(p_condiciones, ''))
    returning id into v_id;
  else
    select estado into v_estado from public.cotizaciones where id = v_id for update;
    if v_estado is distinct from 'borrador' then
      raise exception 'Solo se editan cotizaciones en borrador.' using errcode = 'P0001';
    end if;
    update public.cotizaciones set cliente_id = p_cliente_id, modalidad = p_modalidad, fecha = p_fecha,
      valida_hasta = p_valida_hasta, iva_pct = p_iva_pct, condiciones = coalesce(p_condiciones, '')
    where id = v_id;
    delete from public.cotizacion_items where cotizacion_id = v_id;
  end if;

  insert into public.cotizacion_items (cotizacion_id, orden, tipo, valla_id, descripcion, cantidad, meses, valor_unitario)
  select v_id, n, (i ->> 'tipo')::public.tipo_item, nullif(i ->> 'valla_id', '')::uuid, i ->> 'descripcion',
         (i ->> 'cantidad')::numeric, (i ->> 'meses')::smallint, (i ->> 'valor_unitario')::numeric
  from jsonb_array_elements(p_items) with ordinality as t(i, n);

  select sum(total) into v_sub from public.cotizacion_items where cotizacion_id = v_id;
  update public.cotizaciones
     set subtotal = v_sub, iva = round(v_sub * iva_pct / 100, 0), total = v_sub + round(v_sub * iva_pct / 100, 0)
   where id = v_id;
  return v_id;
end $$;

create function public.cambiar_estado_cotizacion(p_id uuid, p_estado public.estado_cotizacion) returns void
language plpgsql security definer set search_path = '' as $$
declare v_c public.cotizaciones;
begin
  perform private.exigir_rol('admin', 'operador');
  select * into v_c from public.cotizaciones where id = p_id for update;
  if not found then raise exception 'La cotización no existe.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.contratos where cotizacion_id = p_id)
     or exists (select 1 from public.facturas where cotizacion_id = p_id and anulada_en is null) then
    raise exception 'La cotización ya se convirtió y no cambia de estado.' using errcode = 'P0001';
  end if;
  if not ((v_c.estado, p_estado) in (
      ('borrador', 'enviada'), ('enviada', 'aprobada'), ('enviada', 'rechazada'),
      ('enviada', 'borrador'), ('aprobada', 'borrador'), ('rechazada', 'borrador'))) then
    raise exception 'No se puede pasar de % a %.', v_c.estado, p_estado using errcode = 'P0001';
  end if;
  if p_estado in ('enviada', 'aprobada') and v_c.valida_hasta < private.hoy() then
    raise exception 'La cotización está vencida. Vuelve a borrador y amplía la vigencia.' using errcode = 'P0001';
  end if;
  update public.cotizaciones set estado = p_estado where id = p_id;
end $$;

-- ───────────── Contracts ─────────────
-- Creates the contract, one rental per billboard and one scheduled invoice per billing period.
-- Advance payment: each invoice is issued on the first day of the period it covers.
-- A 3-month monthly contract produces 3 invoices.
--   p_vallas:    [{valla_id, meses, canon_mensual}]
--   p_servicios: [{descripcion, cantidad, valor_unitario}]  billed once, on the first invoice
create function private.armar_contrato(
  p_cliente_id uuid, p_cotizacion_id uuid, p_inicio date, p_periodicidad public.periodicidad,
  p_iva_pct numeric, p_condiciones text, p_vallas jsonb, p_servicios jsonb
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_contrato uuid; v_meses int; v_paso int; v_plazo int; v_factura uuid; v_sub numeric; v_iva numeric;
  v_ini date; v_fin date; v_codigo text;
begin
  if coalesce(jsonb_array_length(p_vallas), 0) = 0 then
    raise exception 'El contrato necesita al menos una valla.' using errcode = 'P0001';
  end if;
  select v.codigo into v_codigo from jsonb_array_elements(p_vallas) i
    join public.vallas v on v.id = (i ->> 'valla_id')::uuid where v.estado_base = 'inactiva' limit 1;
  if found then
    raise exception 'La valla % está inactiva y no se puede alquilar.', v_codigo using errcode = 'P0001';
  end if;

  select max((i ->> 'meses')::int) into v_meses from jsonb_array_elements(p_vallas) i;
  v_paso := case p_periodicidad when 'mensual' then 1 when 'bimestral' then 2 when 'trimestral' then 3
                                when 'semestral' then 6 when 'anual' then 12 else v_meses end;
  select dias_pago_factura into v_plazo from public.configuracion where id = 1;

  insert into public.contratos (numero, cliente_id, cotizacion_id, fecha_inicio, fecha_fin, meses, periodicidad, iva_pct, condiciones)
  values (private.siguiente_numero('CT'), p_cliente_id, p_cotizacion_id, p_inicio,
          (p_inicio + make_interval(months => v_meses))::date - 1, v_meses, p_periodicidad, p_iva_pct, coalesce(p_condiciones, ''))
  returning id into v_contrato;

  insert into public.alquileres (contrato_id, valla_id, fecha_inicio, fecha_fin, meses, canon_mensual)
  select v_contrato, (i ->> 'valla_id')::uuid, p_inicio,
         (p_inicio + make_interval(months => (i ->> 'meses')::int))::date - 1,
         (i ->> 'meses')::int, (i ->> 'canon_mensual')::numeric
  from jsonb_array_elements(p_vallas) i;

  -- Every date is computed from the start date, never from the previous period, so a contract
  -- that starts on the 31st does not drift to the 28th after February.
  for k in 0 .. ceil(v_meses::numeric / v_paso)::int - 1 loop
    v_ini := (p_inicio + make_interval(months => k * v_paso))::date;
    v_fin := (p_inicio + make_interval(months => least((k + 1) * v_paso, v_meses)))::date - 1;

    insert into public.facturas (cliente_id, contrato_id, periodo_num, periodo_inicio, periodo_fin,
                                 fecha_emision, fecha_vencimiento, subtotal, iva_pct, iva, total)
    values (p_cliente_id, v_contrato, k + 1, v_ini, v_fin, v_ini, v_ini + v_plazo, 0, p_iva_pct, 0, 0)
    returning id into v_factura;

    -- Months of this period that each billboard actually uses (the last period can be shorter).
    insert into public.factura_items (factura_id, alquiler_id, descripcion, cantidad, valor_unitario)
    select v_factura, a.id, format('Alquiler valla %s, %s', v.codigo, v.nombre),
           least((k + 1) * v_paso, a.meses) - k * v_paso, a.canon_mensual
    from public.alquileres a join public.vallas v on v.id = a.valla_id
    where a.contrato_id = v_contrato and a.meses > k * v_paso;

    if k = 0 then
      insert into public.factura_items (factura_id, descripcion, cantidad, valor_unitario)
      select v_factura, i ->> 'descripcion', (i ->> 'cantidad')::numeric, (i ->> 'valor_unitario')::numeric
      from jsonb_array_elements(coalesce(p_servicios, '[]')) i;
    end if;

    select sum(total) into v_sub from public.factura_items where factura_id = v_factura;
    v_iva := round(v_sub * p_iva_pct / 100, 0);
    update public.facturas set subtotal = v_sub, iva = v_iva, total = v_sub + v_iva where id = v_factura;
  end loop;

  update public.contratos set valor_total = (select sum(total) from public.facturas where contrato_id = v_contrato)
   where id = v_contrato;
  return v_contrato;
end $$;

create function public.crear_contrato(
  p_cliente_id uuid, p_inicio date, p_periodicidad public.periodicidad, p_iva_pct numeric,
  p_condiciones text, p_vallas jsonb, p_servicios jsonb default '[]'
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_rol('admin', 'operador');
  return private.armar_contrato(p_cliente_id, null, p_inicio, p_periodicidad, p_iva_pct, p_condiciones, p_vallas, p_servicios);
end $$;

create function public.convertir_en_contrato(p_cotizacion_id uuid, p_inicio date, p_periodicidad public.periodicidad) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_c public.cotizaciones; v_vallas jsonb; v_servicios jsonb; v_cond text;
begin
  perform private.exigir_rol('admin', 'operador');
  select * into v_c from public.cotizaciones where id = p_cotizacion_id for update;
  if v_c.estado is distinct from 'aprobada' then
    raise exception 'Solo se convierten cotizaciones aprobadas.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.contratos where cotizacion_id = p_cotizacion_id) then
    raise exception 'Esta cotización ya tiene contrato.' using errcode = 'P0001';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('valla_id', valla_id, 'meses', meses, 'canon_mensual', valor_unitario) order by orden) filter (where tipo = 'valla'), '[]'),
         coalesce(jsonb_agg(jsonb_build_object('descripcion', descripcion, 'cantidad', cantidad, 'valor_unitario', valor_unitario) order by orden) filter (where tipo <> 'valla'), '[]')
    into v_vallas, v_servicios from public.cotizacion_items where cotizacion_id = p_cotizacion_id;
  select condiciones_contrato into v_cond from public.configuracion where id = 1;
  return private.armar_contrato(v_c.cliente_id, p_cotizacion_id, p_inicio, p_periodicidad, v_c.iva_pct, v_cond, v_vallas, v_servicios);
end $$;

create function public.cancelar_contrato(p_id uuid, p_fecha date, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_c public.contratos;
begin
  perform private.exigir_rol('admin');
  select * into v_c from public.contratos where id = p_id for update;
  if not found or v_c.cancelado_en is not null then
    raise exception 'El contrato no existe o ya está cancelado.' using errcode = 'P0001';
  end if;
  update public.contratos set cancelado_en = p_fecha, motivo_cancelacion = coalesce(p_motivo, '') where id = p_id;
  -- Free the billboards from the day after, and drop invoices that were never issued.
  update public.alquileres set anulado = true where contrato_id = p_id and fecha_inicio > p_fecha;
  update public.alquileres set fecha_fin = p_fecha where contrato_id = p_id and not anulado and fecha_fin > p_fecha;
  update public.facturas set anulada_en = now(), motivo_anulacion = 'Contrato cancelado'
   where contrato_id = p_id and emitida_en is null and anulada_en is null;
end $$;

-- ───────────── Invoices ─────────────
-- A manual invoice (no contract). p_items: [{descripcion, cantidad, valor_unitario}]
create function private.insertar_factura(
  p_cliente_id uuid, p_cotizacion_id uuid, p_emision date, p_vencimiento date, p_iva_pct numeric, p_notas text, p_items jsonb
) returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid; v_sub numeric; v_iva numeric;
begin
  if coalesce(jsonb_array_length(p_items), 0) = 0 then
    raise exception 'Agrega al menos una línea a la factura.' using errcode = 'P0001';
  end if;
  insert into public.facturas (cliente_id, cotizacion_id, fecha_emision, fecha_vencimiento, subtotal, iva_pct, iva, total, notas)
  values (p_cliente_id, p_cotizacion_id, p_emision, p_vencimiento, 0, p_iva_pct, 0, 0, coalesce(p_notas, '')) returning id into v_id;
  insert into public.factura_items (factura_id, descripcion, cantidad, valor_unitario)
  select v_id, i ->> 'descripcion', (i ->> 'cantidad')::numeric, (i ->> 'valor_unitario')::numeric
  from jsonb_array_elements(p_items) i;
  select sum(total) into v_sub from public.factura_items where factura_id = v_id;
  v_iva := round(v_sub * p_iva_pct / 100, 0);
  update public.facturas set subtotal = v_sub, iva = v_iva, total = v_sub + v_iva where id = v_id;
  return v_id;
end $$;

create function public.crear_factura(
  p_cliente_id uuid, p_emision date, p_vencimiento date, p_iva_pct numeric, p_notas text, p_items jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_rol('admin', 'contabilidad');
  return private.insertar_factura(p_cliente_id, null, p_emision, p_vencimiento, p_iva_pct, p_notas, p_items);
end $$;

-- Only for quotes without billboards (e.g. print only). With billboards the contract is what
-- books the dates, so invoicing directly would leave the billboard showing as available.
create function public.convertir_en_factura(p_cotizacion_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_c public.cotizaciones; v_items jsonb; v_plazo int; v_hoy date := private.hoy();
begin
  perform private.exigir_rol('admin', 'operador', 'contabilidad');
  select * into v_c from public.cotizaciones where id = p_cotizacion_id for update;
  if v_c.estado is distinct from 'aprobada' then
    raise exception 'Solo se convierten cotizaciones aprobadas.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.cotizacion_items where cotizacion_id = p_cotizacion_id and tipo = 'valla') then
    raise exception 'Esta cotización incluye vallas: conviértela en contrato para reservar las fechas. Las facturas se crean solas.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.facturas where cotizacion_id = p_cotizacion_id and anulada_en is null) then
    raise exception 'Esta cotización ya tiene factura.' using errcode = 'P0001';
  end if;
  select jsonb_agg(jsonb_build_object('descripcion', descripcion, 'cantidad', cantidad, 'valor_unitario', valor_unitario) order by orden)
    into v_items from public.cotizacion_items where cotizacion_id = p_cotizacion_id;
  select dias_pago_factura into v_plazo from public.configuracion where id = 1;
  return private.insertar_factura(v_c.cliente_id, p_cotizacion_id, v_hoy, v_hoy + v_plazo, v_c.iva_pct, '', v_items);
end $$;

-- Marks a scheduled invoice as issued. The number can come from the e-invoicing provider;
-- if it is empty, the internal sequence is used.
create function public.emitir_factura(p_id uuid, p_numero text, p_fecha date) returns text
language plpgsql security definer set search_path = '' as $$
declare v_f public.facturas; v_num text := nullif(btrim(coalesce(p_numero, '')), '');
begin
  perform private.exigir_rol('admin', 'contabilidad');
  select * into v_f from public.facturas where id = p_id for update;
  if not found or v_f.emitida_en is not null or v_f.anulada_en is not null then
    raise exception 'Solo se emiten facturas programadas.' using errcode = 'P0001';
  end if;
  if v_f.total <= 0 then raise exception 'No se emite una factura en cero.' using errcode = 'P0001'; end if;
  v_num := coalesce(v_num, private.siguiente_numero('FV'));
  update public.facturas set numero = v_num, emitida_en = now(), fecha_emision = p_fecha,
         fecha_vencimiento = greatest(fecha_vencimiento, p_fecha)
   where id = p_id;
  return v_num;
end $$;

-- p_reprogramar: leave a fresh scheduled copy, for when the invoice only had a mistake.
create function public.anular_factura(p_id uuid, p_motivo text, p_reprogramar boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_f public.facturas; v_nueva uuid;
begin
  perform private.exigir_rol('admin', 'contabilidad');
  select * into v_f from public.facturas where id = p_id for update;
  if not found or v_f.anulada_en is not null then
    raise exception 'La factura no existe o ya está anulada.' using errcode = 'P0001';
  end if;
  if v_f.pagado > 0 then
    raise exception 'La factura tiene abonos. Elimínalos antes de anular.' using errcode = 'P0001';
  end if;
  update public.facturas set anulada_en = now(), motivo_anulacion = coalesce(p_motivo, '') where id = p_id;
  if p_reprogramar then
    insert into public.facturas (cliente_id, contrato_id, cotizacion_id, periodo_num, periodo_inicio, periodo_fin,
                                 fecha_emision, fecha_vencimiento, subtotal, iva_pct, iva, total, notas)
    values (v_f.cliente_id, v_f.contrato_id, v_f.cotizacion_id, v_f.periodo_num, v_f.periodo_inicio, v_f.periodo_fin,
            v_f.fecha_emision, v_f.fecha_vencimiento, v_f.subtotal, v_f.iva_pct, v_f.iva, v_f.total, v_f.notas)
    returning id into v_nueva;
    insert into public.factura_items (factura_id, alquiler_id, descripcion, cantidad, valor_unitario)
    select v_nueva, alquiler_id, descripcion, cantidad, valor_unitario from public.factura_items where factura_id = p_id;
  end if;
  return v_nueva;
end $$;

-- ───────────── Views: derived states, flattened for lists and reports ─────────────
-- security_invoker makes each view respect the RLS of whoever is asking.
create view public.v_vallas with (security_invoker = true) as
select v.*,
  round(v.ancho_m * v.alto_m, 2) as area_m2,
  case when v.estado_base in ('inactiva', 'mantenimiento') then v.estado_base
       when act.id is not null then 'alquilada'::public.estado_valla
       when v.estado_base = 'reservada' or prox.id is not null then 'reservada'::public.estado_valla
       else 'disponible'::public.estado_valla end as estado,
  act.cliente_id, act.cliente, act.contrato_id, act.contrato, act.fecha_fin as alquilada_hasta,
  act.fecha_fin - private.hoy() as dias_para_vencer,
  coalesce(act.fecha_fin - private.hoy() <= cfg.dias_alerta_contrato, false) as por_vencer,
  prox.fecha_inicio as proximo_inicio
from public.vallas v
left join public.configuracion cfg on cfg.id = 1
left join lateral (
  select a.id, a.fecha_fin, c.id as contrato_id, c.numero as contrato, cl.id as cliente_id, cl.nombre as cliente
  from public.alquileres a join public.contratos c on c.id = a.contrato_id join public.clientes cl on cl.id = c.cliente_id
  where a.valla_id = v.id and not a.anulado and private.hoy() between a.fecha_inicio and a.fecha_fin
) act on true
left join lateral (
  select a.id, a.fecha_inicio from public.alquileres a
  where a.valla_id = v.id and not a.anulado and a.fecha_inicio > private.hoy()
  order by a.fecha_inicio limit 1
) prox on true;

create view public.v_cotizaciones with (security_invoker = true) as
select q.id, q.numero, q.cliente_id, cl.nombre as cliente, q.modalidad, q.fecha, q.valida_hasta,
  case when q.estado in ('borrador', 'enviada') and q.valida_hasta < private.hoy()
       then 'vencida'::public.estado_cotizacion else q.estado end as estado,
  q.estado as estado_base, q.iva_pct, q.subtotal, q.iva, q.total, q.condiciones, q.created_at,
  c.id as contrato_id, c.numero as contrato, f.id as factura_id
from public.cotizaciones q
join public.clientes cl on cl.id = q.cliente_id
left join public.contratos c on c.cotizacion_id = q.id
left join public.facturas f on f.cotizacion_id = q.id and f.anulada_en is null;

create view public.v_contratos with (security_invoker = true) as
select c.*, cl.nombre as cliente, q.numero as cotizacion,
  case when c.cancelado_en is not null then 'cancelado'
       when c.fecha_fin < private.hoy() then 'finalizado'
       when c.fecha_inicio > private.hoy() then 'programado'
       when c.fecha_fin - private.hoy() <= cfg.dias_alerta_contrato then 'por_vencer'
       else 'vigente' end as estado,
  c.fecha_fin - private.hoy() as dias_para_vencer,
  (select string_agg(v.codigo, ', ' order by v.codigo) from public.alquileres a
     join public.vallas v on v.id = a.valla_id where a.contrato_id = c.id) as vallas
from public.contratos c
join public.clientes cl on cl.id = c.cliente_id
left join public.configuracion cfg on cfg.id = 1
left join public.cotizaciones q on q.id = c.cotizacion_id;

create view public.v_alquileres with (security_invoker = true) as
select a.id, a.contrato_id, c.numero as contrato, c.cliente_id, cl.nombre as cliente, a.valla_id,
  v.codigo, v.nombre as valla, a.fecha_inicio, a.fecha_fin, a.meses, a.canon_mensual, c.periodicidad,
  case when a.anulado then 'anulado' when a.fecha_fin < private.hoy() then 'finalizado'
       when a.fecha_inicio > private.hoy() then 'programado' else 'activo' end as estado
from public.alquileres a
join public.contratos c on c.id = a.contrato_id
join public.clientes cl on cl.id = c.cliente_id
join public.vallas v on v.id = a.valla_id;

create view public.v_facturas with (security_invoker = true) as
select f.*, cl.nombre as cliente, cl.documento, c.numero as contrato,
  f.total - f.pagado as saldo,
  case when f.anulada_en is not null then 'anulada'
       when f.emitida_en is null then 'programada'
       when f.pagado >= f.total then 'pagada'
       when f.fecha_vencimiento < private.hoy() then 'vencida'
       when f.pagado > 0 then 'parcial'
       else 'pendiente' end as estado,
  case when f.emitida_en is not null and f.anulada_en is null and f.pagado < f.total
       then greatest(private.hoy() - f.fecha_vencimiento, 0) else 0 end as dias_mora
from public.facturas f
join public.clientes cl on cl.id = f.cliente_id
left join public.contratos c on c.id = f.contrato_id;

create view public.v_pagos_clientes with (security_invoker = true) as
select p.*, f.numero as factura, f.cliente_id, cl.nombre as cliente
from public.pagos_clientes p join public.facturas f on f.id = p.factura_id join public.clientes cl on cl.id = f.cliente_id;

create view public.v_cuentas_por_pagar with (security_invoker = true) as
select c.*, p.nombre as proveedor, p.documento, c.total - c.pagado as saldo,
  case when c.pagado >= c.total then 'pagada' when c.fecha_vencimiento < private.hoy() then 'vencida'
       when c.pagado > 0 then 'parcial' else 'pendiente' end as estado,
  case when c.pagado < c.total then greatest(private.hoy() - c.fecha_vencimiento, 0) else 0 end as dias_mora
from public.cuentas_por_pagar c join public.proveedores p on p.id = c.proveedor_id;

create view public.v_pagos_proveedores with (security_invoker = true) as
select p.*, c.concepto, c.numero_factura, c.proveedor_id, pr.nombre as proveedor
from public.pagos_proveedores p join public.cuentas_por_pagar c on c.id = p.cuenta_id join public.proveedores pr on pr.id = c.proveedor_id;

create view public.v_liquidaciones with (security_invoker = true) as
select l.*, t.nombre as tipo, v.codigo as valla, ve.placa as vehiculo,
  l.estado <> 'pagada' and l.fecha_limite < private.hoy() as vencida
from public.liquidaciones l
join public.tipos_impuesto t on t.id = l.tipo_id
left join public.vallas v on v.id = l.valla_id
left join public.vehiculos ve on ve.id = l.vehiculo_id;

create view public.v_cartera_clientes with (security_invoker = true) as
select cliente_id, cliente, documento, count(*)::int as facturas, sum(saldo) as saldo,
  coalesce(sum(saldo) filter (where dias_mora = 0), 0)              as al_dia,
  coalesce(sum(saldo) filter (where dias_mora between 1 and 30), 0)  as mora_30,
  coalesce(sum(saldo) filter (where dias_mora between 31 and 60), 0) as mora_60,
  coalesce(sum(saldo) filter (where dias_mora > 60), 0)              as mora_mas,
  max(dias_mora) as dias_mora
from public.v_facturas
where estado in ('pendiente', 'parcial', 'vencida')
group by cliente_id, cliente, documento;

-- ───────────── Dashboard and evaluation ─────────────
create function public.resumen_periodo(p_desde date, p_hasta date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'facturado',          (select coalesce(sum(total), 0) from public.facturas where emitida_en is not null and anulada_en is null and fecha_emision between p_desde and p_hasta),
    'iva_facturado',      (select coalesce(sum(iva), 0) from public.facturas where emitida_en is not null and anulada_en is null and fecha_emision between p_desde and p_hasta),
    'recaudado',          (select coalesce(sum(valor), 0) from public.pagos_clientes where fecha between p_desde and p_hasta),
    'gastos',             (select coalesce(sum(total), 0) from public.cuentas_por_pagar where fecha between p_desde and p_hasta),
    'pagado_proveedores', (select coalesce(sum(valor), 0) from public.pagos_proveedores where fecha between p_desde and p_hasta),
    'impuestos_pagados',  (select coalesce(sum(valor), 0) from public.liquidaciones where estado = 'pagada' and fecha_pago between p_desde and p_hasta),
    'cotizaciones',       (select count(*) from public.cotizaciones where fecha between p_desde and p_hasta),
    'cotizaciones_aprobadas', (select count(*) from public.cotizaciones where estado = 'aprobada' and fecha between p_desde and p_hasta),
    'contratos',          (select count(*) from public.contratos where fecha_inicio between p_desde and p_hasta and cancelado_en is null))
$$;

create function public.tablero() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'por_cobrar',       (select coalesce(sum(saldo), 0) from public.v_cartera_clientes),
    'cobro_vencido',    (select coalesce(sum(mora_30 + mora_60 + mora_mas), 0) from public.v_cartera_clientes),
    'mora_maxima',      (select coalesce(max(dias_mora), 0) from public.v_cartera_clientes),
    'por_pagar',        (select coalesce(sum(saldo), 0) from public.v_cuentas_por_pagar where estado <> 'pagada'),
    'pago_vencido',     (select coalesce(sum(saldo), 0) from public.v_cuentas_por_pagar where estado = 'vencida'),
    'impuestos',        (select coalesce(sum(valor), 0) from public.liquidaciones where estado <> 'pagada'),
    'vallas',           (select coalesce(jsonb_object_agg(estado, n), '{}') from (select estado, count(*) n from public.v_vallas group by estado) s),
    'canon_activo',     (select coalesce(sum(canon_mensual), 0) from public.v_alquileres where estado = 'activo'))
$$;

create function public.serie_mensual(p_meses int) returns table (mes date, facturado numeric, recaudado numeric)
language sql stable set search_path = '' as $$
  select m::date,
    (select coalesce(sum(total), 0) from public.facturas where emitida_en is not null and anulada_en is null and fecha_emision >= m and fecha_emision < m + interval '1 month'),
    (select coalesce(sum(valor), 0) from public.pagos_clientes where fecha >= m and fecha < m + interval '1 month')
  from generate_series(date_trunc('month', private.hoy()::timestamp) - make_interval(months => p_meses - 1),
                       date_trunc('month', private.hoy()::timestamp), interval '1 month') m
$$;

-- Performance per billboard. Income excludes IVA; collected income is the paid share of each invoice.
create function public.rendimiento_vallas(p_desde date, p_hasta date)
returns table (valla_id uuid, codigo text, nombre text, dias_alquilada int, ocupacion_pct numeric, facturado numeric, recaudado numeric)
language sql stable set search_path = '' as $$
  select v.id, v.codigo, v.nombre, d.dias,
         round(100.0 * d.dias / (p_hasta - p_desde + 1), 1), coalesce(i.facturado, 0), coalesce(i.recaudado, 0)
  from public.vallas v
  cross join lateral (
    select coalesce(sum(least(a.fecha_fin, p_hasta) - greatest(a.fecha_inicio, p_desde) + 1), 0)::int as dias
    from public.alquileres a
    where a.valla_id = v.id and not a.anulado and a.fecha_inicio <= p_hasta and a.fecha_fin >= p_desde) d
  cross join lateral (
    select sum(fi.total) as facturado, round(sum(fi.total * f.pagado / nullif(f.total, 0)), 0) as recaudado
    from public.factura_items fi
    join public.facturas f on f.id = fi.factura_id
    join public.alquileres a on a.id = fi.alquiler_id
    where a.valla_id = v.id and f.emitida_en is not null and f.anulada_en is null
      and f.fecha_emision between p_desde and p_hasta) i
  where v.estado_base <> 'inactiva' or d.dias > 0
  order by v.codigo
$$;
