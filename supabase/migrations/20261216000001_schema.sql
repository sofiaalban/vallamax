-- Vallamax 1/4: tables, constraints, indexes and updated_at triggers.
-- Domain names (tables, columns, states) are in Spanish because they match what the
-- staff sees on screen; comments are in English.

create extension if not exists btree_gist with schema extensions;

-- Helpers the Data API must never expose live in "private".
create schema if not exists private;

create type public.rol_usuario        as enum ('admin', 'operador', 'contabilidad');
create type public.categoria_tercero  as enum ('impresion_lona', 'estructura_mantenimiento', 'transporte_vehiculos', 'impuestos_tramites', 'otros');
create type public.estado_valla       as enum ('disponible', 'alquilada', 'mantenimiento', 'reservada', 'inactiva');
create type public.estado_cotizacion  as enum ('borrador', 'enviada', 'aprobada', 'rechazada', 'vencida');
create type public.modalidad_cotizacion as enum ('alquiler', 'impresion', 'completo');
create type public.tipo_item          as enum ('valla', 'impresion_lona', 'instalacion', 'otro');
create type public.periodicidad       as enum ('mensual', 'bimestral', 'trimestral', 'semestral', 'anual', 'unico');
create type public.metodo_pago        as enum ('transferencia', 'efectivo', 'consignacion', 'cheque', 'tarjeta', 'pse', 'retencion', 'otro');
create type public.modo_tarifa        as enum ('porcentaje', 'por_mil', 'valor_unitario');
create type public.estado_liquidacion as enum ('calculada', 'pendiente_pago', 'pagada');
create type public.estado_certificado as enum ('no_requiere', 'por_solicitar', 'solicitado', 'recibido');
create type public.tipo_recordatorio  as enum (
  'control_pagos', 'pago_proveedor', 'emitir_factura', 'vencimiento_contrato', 'cobro_factura',
  'impuesto_municipal', 'soat', 'seguro_vehicular', 'tecnomecanica', 'solicitud_liquidacion', 'certificado_pago');
create type public.estado_recordatorio as enum ('pendiente', 'hecho', 'resuelto', 'descartado');
create type public.estado_sync        as enum ('pendiente', 'sincronizado', 'error');

-- "Today" in Pasto. The database runs in UTC, so current_date is wrong after 7 p.m.
create function private.hoy() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Bogota')::date
$$;

-- ───────────── Identity and settings ─────────────
create table public.perfiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  nombre      text not null default '',
  email       text not null default '',
  rol         public.rol_usuario not null default 'operador',
  activo      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.configuracion (
  id                       smallint primary key default 1 check (id = 1),
  razon_social             text not null default 'Vallamax',
  nit                      text not null default '',
  representante            text not null default '',
  direccion                text not null default '',
  ciudad                   text not null default 'Pasto, Nariño',
  telefono                 text not null default '',
  correo                   text not null default '',
  iva_pct                  numeric(5,2) not null default 19 check (iva_pct between 0 and 100),
  precio_lona_m2           numeric(14,2) not null default 0 check (precio_lona_m2 >= 0),
  precio_instalacion       numeric(14,2) not null default 0 check (precio_instalacion >= 0),
  dias_pago_factura        smallint not null default 0 check (dias_pago_factura between 0 and 180),
  dias_alerta_contrato     smallint not null default 30 check (dias_alerta_contrato between 1 and 365),
  dias_vigencia_cotizacion smallint not null default 15 check (dias_vigencia_cotizacion between 1 and 365),
  dia_control_pagos        smallint not null default 1 check (dia_control_pagos between 1 and 28),
  condiciones_cotizacion   text not null default '',
  condiciones_contrato     text not null default '',
  updated_at               timestamptz not null default now()
);

-- One counter per prefix and year: COT-2026-0001, CT-2026-0001, FV-2026-0001.
create table private.consecutivos (
  prefijo text not null,
  anio    int  not null,
  ultimo  int  not null,
  primary key (prefijo, anio)
);

-- ───────────── CRM ─────────────
create table public.clientes (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (btrim(nombre) <> ''),
  documento   text not null unique check (btrim(documento) <> ''),
  categoria   public.categoria_tercero not null default 'otros',
  contacto    text not null default '',
  telefono    text not null default '',
  correo      text not null default '',
  direccion   text not null default '',
  ciudad      text not null default 'Pasto',
  notas       text not null default '',
  activo      boolean not null default true,
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.proveedores (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (btrim(nombre) <> ''),
  documento   text not null unique check (btrim(documento) <> ''),
  categoria   public.categoria_tercero not null default 'otros',
  contacto    text not null default '',
  telefono    text not null default '',
  correo      text not null default '',
  direccion   text not null default '',
  ciudad      text not null default 'Pasto',
  notas       text not null default '',
  activo      boolean not null default true,
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.proveedor_cuentas (
  id            uuid primary key default gen_random_uuid(),
  proveedor_id  uuid not null references public.proveedores (id) on delete cascade,
  banco         text not null check (btrim(banco) <> ''),
  tipo_cuenta   text not null check (tipo_cuenta in ('ahorros', 'corriente', 'billetera')),
  numero        text not null check (btrim(numero) <> ''),
  titular       text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.vehiculos (
  id                   uuid primary key default gen_random_uuid(),
  placa                text not null unique check (placa = upper(placa) and btrim(placa) <> ''),
  tipo                 text not null default 'camioneta',
  marca                text not null default '',
  modelo               text not null default '',
  soat_vence           date,
  seguro_tipo          text not null default 'terceros' check (seguro_tipo in ('terceros', 'todo_riesgo')),
  seguro_vence         date,
  tecnomecanica_vence  date,
  impuesto_vence       date,
  notas                text not null default '',
  activo               boolean not null default true,
  created_by           uuid default auth.uid() references auth.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- ───────────── Billboards ─────────────
-- estado_base holds only what a person decides. "alquilada" and "reservada por contrato"
-- are derived from the rentals in v_vallas, so the state can never go stale.
create table public.vallas (
  id               uuid primary key default gen_random_uuid(),
  codigo           text not null unique check (btrim(codigo) <> ''),
  nombre           text not null check (btrim(nombre) <> ''),
  ubicacion        text not null default '',
  referencia       text not null default '',
  latitud          numeric(9,6) check (latitud between -90 and 90),
  longitud         numeric(9,6) check (longitud between -180 and 180),
  ancho_m          numeric(6,2) not null check (ancho_m > 0),
  alto_m           numeric(6,2) not null check (alto_m > 0),
  iluminada        boolean not null default false,
  tipo_estructura  text not null default 'tubular',
  canon_mensual    numeric(14,2) not null default 0 check (canon_mensual >= 0),
  estado_base      public.estado_valla not null default 'disponible' check (estado_base <> 'alquilada'),
  notas            text not null default '',
  created_by       uuid default auth.uid() references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.valla_historial (
  id          uuid primary key default gen_random_uuid(),
  valla_id    uuid not null references public.vallas (id) on delete cascade,
  anterior    public.estado_valla,
  nuevo       public.estado_valla not null,
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

-- ───────────── Quotes ─────────────
create table public.cotizaciones (
  id            uuid primary key default gen_random_uuid(),
  numero        text not null unique,
  cliente_id    uuid not null references public.clientes (id) on delete restrict,
  modalidad     public.modalidad_cotizacion not null default 'completo',
  fecha         date not null default private.hoy(),
  valida_hasta  date not null,
  estado        public.estado_cotizacion not null default 'borrador' check (estado <> 'vencida'),
  iva_pct       numeric(5,2) not null check (iva_pct between 0 and 100),
  subtotal      numeric(14,2) not null default 0,
  iva           numeric(14,2) not null default 0,
  total         numeric(14,2) not null default 0,
  condiciones   text not null default '',
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (valida_hasta >= fecha)
);

create table public.cotizacion_items (
  id              uuid primary key default gen_random_uuid(),
  cotizacion_id   uuid not null references public.cotizaciones (id) on delete cascade,
  orden           smallint not null,
  tipo            public.tipo_item not null,
  valla_id        uuid references public.vallas (id) on delete restrict,
  descripcion     text not null check (btrim(descripcion) <> ''),
  cantidad        numeric(10,2) not null default 1 check (cantidad > 0),
  meses           smallint not null default 1 check (meses between 1 and 120),
  valor_unitario  numeric(14,2) not null check (valor_unitario >= 0),
  total           numeric(14,2) generated always as (round(cantidad * meses * valor_unitario, 0)) stored,
  -- A billboard line is always one billboard for N months; other lines have no months.
  check ((tipo = 'valla' and valla_id is not null and cantidad = 1) or (tipo <> 'valla' and meses = 1))
);

-- ───────────── Contracts and rentals ─────────────
create table public.contratos (
  id             uuid primary key default gen_random_uuid(),
  numero         text not null unique,
  cliente_id     uuid not null references public.clientes (id) on delete restrict,
  cotizacion_id  uuid unique references public.cotizaciones (id) on delete restrict,
  fecha_inicio   date not null,
  fecha_fin      date not null,
  meses          smallint not null check (meses between 1 and 120),
  periodicidad   public.periodicidad not null default 'mensual',
  iva_pct        numeric(5,2) not null check (iva_pct between 0 and 100),
  valor_total    numeric(14,2) not null default 0,
  condiciones    text not null default '',
  firmado_en     date,
  cancelado_en   date,
  motivo_cancelacion text not null default '',
  created_by     uuid default auth.uid() references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (fecha_fin >= fecha_inicio)
);

create table public.alquileres (
  id             uuid primary key default gen_random_uuid(),
  contrato_id    uuid not null references public.contratos (id) on delete restrict,
  valla_id       uuid not null references public.vallas (id) on delete restrict,
  fecha_inicio   date not null,
  fecha_fin      date not null,
  meses          smallint not null check (meses between 1 and 120),
  canon_mensual  numeric(14,2) not null check (canon_mensual >= 0),
  anulado        boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (fecha_fin >= fecha_inicio),
  -- The database itself refuses to rent one billboard twice on the same dates.
  constraint alquileres_sin_cruce exclude using gist (
    valla_id with =, daterange(fecha_inicio, fecha_fin, '[]') with &&) where (not anulado)
);

-- ───────────── Invoices ─────────────
-- emitida_en null = scheduled: it exists because the contract plans it, but it is not
-- receivable yet. pendiente / parcial / pagada / vencida are derived in v_facturas.
create table public.facturas (
  id                 uuid primary key default gen_random_uuid(),
  numero             text unique,
  cliente_id         uuid not null references public.clientes (id) on delete restrict,
  contrato_id        uuid references public.contratos (id) on delete restrict,
  cotizacion_id      uuid references public.cotizaciones (id) on delete restrict,
  periodo_num        smallint,
  periodo_inicio     date,
  periodo_fin        date,
  fecha_emision      date not null,
  fecha_vencimiento  date not null,
  subtotal           numeric(14,2) not null check (subtotal >= 0),
  iva_pct            numeric(5,2) not null check (iva_pct between 0 and 100),
  iva                numeric(14,2) not null check (iva >= 0),
  total              numeric(14,2) not null check (total >= 0),
  pagado             numeric(14,2) not null default 0 check (pagado >= 0),
  notas              text not null default '',
  emitida_en         timestamptz,
  anulada_en         timestamptz,
  motivo_anulacion   text not null default '',
  created_by         uuid default auth.uid() references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (fecha_vencimiento >= fecha_emision),
  check (total = subtotal + iva),
  check (emitida_en is null or numero is not null),
  constraint facturas_pago_maximo check (pagado <= total)
);
create unique index facturas_periodo_unico on public.facturas (contrato_id, periodo_num) where anulada_en is null;
create unique index facturas_cotizacion_unica on public.facturas (cotizacion_id) where anulada_en is null;

create table public.factura_items (
  id              uuid primary key default gen_random_uuid(),
  factura_id      uuid not null references public.facturas (id) on delete cascade,
  alquiler_id     uuid references public.alquileres (id) on delete restrict,
  descripcion     text not null check (btrim(descripcion) <> ''),
  cantidad        numeric(10,2) not null default 1 check (cantidad > 0),
  valor_unitario  numeric(14,2) not null check (valor_unitario >= 0),
  total           numeric(14,2) generated always as (round(cantidad * valor_unitario, 0)) stored
);

create table public.pagos_clientes (
  id          uuid primary key default gen_random_uuid(),
  factura_id  uuid not null references public.facturas (id) on delete restrict,
  fecha       date not null default private.hoy(),
  valor       numeric(14,2) not null check (valor > 0),
  metodo      public.metodo_pago not null default 'transferencia',
  referencia  text not null default '',
  nota        text not null default '',
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ───────────── Accounts payable and taxes ─────────────
create table public.cuentas_por_pagar (
  id                 uuid primary key default gen_random_uuid(),
  proveedor_id       uuid not null references public.proveedores (id) on delete restrict,
  numero_factura     text not null default '',
  concepto           text not null check (btrim(concepto) <> ''),
  valla_id           uuid references public.vallas (id) on delete set null,
  vehiculo_id        uuid references public.vehiculos (id) on delete set null,
  fecha              date not null default private.hoy(),
  fecha_vencimiento  date not null,
  total              numeric(14,2) not null check (total > 0),
  pagado             numeric(14,2) not null default 0 check (pagado >= 0),
  notas              text not null default '',
  created_by         uuid default auth.uid() references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (fecha_vencimiento >= fecha),
  constraint cuentas_pago_maximo check (pagado <= total)
);

create table public.pagos_proveedores (
  id          uuid primary key default gen_random_uuid(),
  cuenta_id   uuid not null references public.cuentas_por_pagar (id) on delete restrict,
  fecha       date not null default private.hoy(),
  valor       numeric(14,2) not null check (valor > 0),
  metodo      public.metodo_pago not null default 'transferencia',
  referencia  text not null default '',
  nota        text not null default '',
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.tipos_impuesto (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null unique check (btrim(nombre) <> ''),
  modo        public.modo_tarifa not null default 'porcentaje',
  tarifa      numeric(14,4) not null default 0 check (tarifa >= 0),
  activo      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- modo and tarifa are copied from tipos_impuesto: changing a rate must not rewrite
-- settlements that were already calculated.
create table public.liquidaciones (
  id                  uuid primary key default gen_random_uuid(),
  tipo_id             uuid not null references public.tipos_impuesto (id) on delete restrict,
  periodo             text not null check (btrim(periodo) <> ''),
  valla_id            uuid references public.vallas (id) on delete set null,
  vehiculo_id         uuid references public.vehiculos (id) on delete set null,
  modo                public.modo_tarifa not null,
  base                numeric(14,2) not null check (base >= 0),
  tarifa              numeric(14,4) not null check (tarifa >= 0),
  ajuste              numeric(14,2) not null default 0,
  valor               numeric(14,2) generated always as (
                        round(base * tarifa / case modo when 'porcentaje' then 100 when 'por_mil' then 1000 else 1 end, 0) + ajuste) stored,
  fecha_limite        date not null,
  estado              public.estado_liquidacion not null default 'calculada',
  fecha_pago          date,
  metodo              public.metodo_pago,
  referencia          text not null default '',
  certificado         public.estado_certificado not null default 'no_requiere',
  certificado_fecha   date,
  notas               text not null default '',
  created_by          uuid default auth.uid() references auth.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (valor >= 0),
  check (estado <> 'pagada' or fecha_pago is not null),
  check (certificado <> 'por_solicitar' or certificado_fecha is not null)
);

-- ───────────── Reminders and Google Calendar ─────────────
create table public.recordatorios (
  id                uuid primary key default gen_random_uuid(),
  tipo              public.tipo_recordatorio not null,
  titulo            text not null check (btrim(titulo) <> ''),
  notas             text not null default '',
  fecha_objetivo    date not null,
  fecha_aviso       date generated always as (fecha_objetivo - 1) stored, -- the T-1 rule
  origen            text,            -- null = manual; otherwise 'facturas:<id>', 'vehiculos:<id>'...
  enlace            text not null default '',
  estado            public.estado_recordatorio not null default 'pendiente',
  sync_estado       public.estado_sync not null default 'pendiente',
  sync_intentos     smallint not null default 0,
  sync_proximo      timestamptz not null default now(),
  sync_error        text,
  sincronizado_en   timestamptz,
  google_event_id   text,
  created_by        uuid default auth.uid() references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (tipo, origen)
);

-- The refresh token is stored encrypted (AES-256-GCM) and only the server can read this table.
create table public.google_conexion (
  id                     smallint primary key default 1 check (id = 1),
  refresh_token_cifrado  text,
  conectado_en           timestamptz,
  ultimo_error           text,
  ultima_sync            timestamptz,
  updated_at             timestamptz not null default now()
);

-- ───────────── Indexes: foreign keys and the date columns that lists filter by ─────────────
create index on public.clientes (nombre);
create index on public.proveedores (nombre);
create index on public.proveedor_cuentas (proveedor_id);
create index on public.valla_historial (valla_id, created_at desc);
create index on public.cotizaciones (cliente_id);
create index on public.cotizaciones (estado, valida_hasta);
create index on public.cotizacion_items (cotizacion_id);
create index on public.cotizacion_items (valla_id);
create index on public.contratos (cliente_id);
create index on public.contratos (fecha_fin) where cancelado_en is null;
create index on public.alquileres (contrato_id);
create index on public.alquileres (valla_id, fecha_inicio);
create index on public.facturas (cliente_id);
create index on public.facturas (fecha_emision);
create index facturas_cartera on public.facturas (fecha_vencimiento) where emitida_en is not null and anulada_en is null and pagado < total;
create index on public.factura_items (factura_id);
create index on public.factura_items (alquiler_id);
create index on public.pagos_clientes (factura_id);
create index on public.pagos_clientes (fecha);
create index on public.cuentas_por_pagar (proveedor_id);
create index cuentas_pendientes on public.cuentas_por_pagar (fecha_vencimiento) where pagado < total;
create index on public.pagos_proveedores (cuenta_id);
create index on public.pagos_proveedores (fecha);
create index on public.liquidaciones (tipo_id);
create index on public.liquidaciones (estado, fecha_limite);
create index on public.recordatorios (estado, fecha_objetivo);
create index recordatorios_por_sincronizar on public.recordatorios (sync_proximo) where sync_estado <> 'sincronizado';

-- ───────────── updated_at on every table that has the column ─────────────
create function private.tocar_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

do $$
declare t text;
begin
  for t in select table_name from information_schema.columns
           where table_schema = 'public' and column_name = 'updated_at'
  loop
    execute format('create trigger zz_updated_at before update on public.%I for each row execute function private.tocar_updated_at()', t);
  end loop;
end $$;
