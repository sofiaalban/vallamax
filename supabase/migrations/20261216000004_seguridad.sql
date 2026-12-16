-- Vallamax 4/4: Row Level Security, grants and initial data.
--
--                         admin   operador   contabilidad
-- CRM, suppliers           W         W            W
-- Billboards, vehicles     W         W            R
-- Quotes, contracts        W         W            R        (through functions)
-- Invoices, payments       W         R            W
-- Payables, taxes          W         R            W
-- Supplier bank accounts   W         -            W
-- Settings, users          W         R/own        R/own
-- Deleting                 admin only
--
-- Two locks: GRANT says which columns the API may touch, RLS says who may touch which rows.

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public;
grant usage on schema public to authenticated, service_role;
grant usage on schema private to authenticated, service_role;
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to authenticated, service_role;
-- Only the helpers that policies, views and column defaults call from the user's session.
grant execute on function private.hoy(), private.rol(), private.tiene_rol(public.rol_usuario[]) to authenticated, service_role;

grant select on all tables in schema public to authenticated;
revoke select on public.google_conexion from authenticated;

-- Read: any active user.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public'
           and tablename not in ('perfiles', 'google_conexion', 'proveedor_cuentas') loop
    execute format('create policy leer on public.%I for select to authenticated using ((select private.rol()) is not null)', t);
  end loop;
end $$;
create policy leer on public.perfiles for select to authenticated
  using (id = (select auth.uid()) or (select private.tiene_rol('admin')));
create policy leer on public.proveedor_cuentas for select to authenticated
  using ((select private.tiene_rol('admin', 'contabilidad')));

-- Write: insert and update by role, delete by admin.
do $$
declare r record;
begin
  for r in select * from (values
    ('clientes',           '''admin'',''operador'',''contabilidad'''),
    ('proveedores',        '''admin'',''operador'',''contabilidad'''),
    ('proveedor_cuentas',  '''admin'',''contabilidad'''),
    ('vehiculos',          '''admin'',''operador'''),
    ('vallas',             '''admin'',''operador'''),
    ('pagos_clientes',     '''admin'',''contabilidad'''),
    ('cuentas_por_pagar',  '''admin'',''contabilidad'''),
    ('pagos_proveedores',  '''admin'',''contabilidad'''),
    ('tipos_impuesto',     '''admin'',''contabilidad'''),
    ('liquidaciones',      '''admin'',''contabilidad'''),
    ('recordatorios',      '''admin'',''operador'',''contabilidad''')) x(tabla, roles)
  loop
    execute format('create policy crear on public.%I for insert to authenticated with check ((select private.tiene_rol(%s)))', r.tabla, r.roles);
    execute format('create policy editar on public.%I for update to authenticated using ((select private.tiene_rol(%s))) with check ((select private.tiene_rol(%2$s)))', r.tabla, r.roles);
    execute format('create policy borrar on public.%I for delete to authenticated using ((select private.tiene_rol(''admin'')))', r.tabla);
    execute format('grant insert, update, delete on public.%I to authenticated', r.tabla);
  end loop;
end $$;

create policy editar on public.perfiles for update to authenticated
  using ((select private.tiene_rol('admin'))) with check ((select private.tiene_rol('admin')));
grant update (nombre, rol, activo) on public.perfiles to authenticated;

create policy editar on public.configuracion for update to authenticated
  using ((select private.tiene_rol('admin'))) with check ((select private.tiene_rol('admin')));
grant update on public.configuracion to authenticated;

create policy editar on public.contratos for update to authenticated
  using ((select private.tiene_rol('admin', 'operador'))) with check ((select private.tiene_rol('admin', 'operador')));
grant update (condiciones, firmado_en) on public.contratos to authenticated;

-- "pagado" belongs to the payments trigger and sync_* to the server: nobody writes them by hand.
-- Payments are never edited: the admin deletes the wrong one and it is registered again.
revoke insert, update on public.cuentas_por_pagar, public.recordatorios from authenticated;
revoke update on public.pagos_clientes, public.pagos_proveedores from authenticated;
grant insert (proveedor_id, numero_factura, concepto, valla_id, vehiculo_id, fecha, fecha_vencimiento, total, notas),
      update (proveedor_id, numero_factura, concepto, valla_id, vehiculo_id, fecha, fecha_vencimiento, total, notas)
  on public.cuentas_por_pagar to authenticated;
grant insert (tipo, titulo, notas, fecha_objetivo), update (titulo, notas, fecha_objetivo, estado)
  on public.recordatorios to authenticated;

-- ───────────── Initial data ─────────────
insert into public.configuracion (id, condiciones_cotizacion, condiciones_contrato) values (1,
  E'Pago anticipado al inicio de cada periodo.\nLa valla se reserva al firmar el contrato.\nLos valores no incluyen permisos adicionales.',
  E'PRIMERA. Objeto: EL ARRENDADOR concede a EL ARRENDATARIO el uso publicitario de las vallas relacionadas en este contrato, durante el plazo indicado.\n\nSEGUNDA. Pago: EL ARRENDATARIO pagará de forma anticipada, al inicio de cada periodo, los valores de la tabla de facturación.\n\nTERCERA. Contenido: EL ARRENDATARIO responde por el contenido de la publicidad y por los derechos sobre las piezas que entregue.\n\nCUARTA. Mantenimiento: EL ARRENDADOR mantendrá en buen estado la estructura y la iluminación de la valla.\n\nQUINTA. Terminación: cualquiera de las partes podrá terminar el contrato por incumplimiento de la otra, mediante aviso escrito.');
insert into public.google_conexion (id) values (1);

-- Rates start at 0 on purpose: they depend on the municipal tax statute and on the company's
-- tax regime, so the accountant must confirm and fill them in.
insert into public.tipos_impuesto (nombre, modo) values
  ('Publicidad exterior visual', 'valor_unitario'),
  ('Industria y comercio (ICA)', 'por_mil'),
  ('Impuesto vehicular', 'porcentaje'),
  ('Retención en la fuente', 'porcentaje'),
  ('IVA', 'porcentaje');
