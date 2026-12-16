-- Optional: fictional data to try the app. Run it in the SQL editor on a TEST project only.
-- Names, tax ids and amounts are invented. Dates are relative to today.
do $$
declare
  h date := private.hoy(); v uuid[]; c uuid[]; p uuid[]; ve uuid; k1 uuid; k2 uuid; k3 uuid; cu uuid; f record; q uuid;
begin
  with x as (insert into public.vallas (codigo, nombre, ubicacion, ancho_m, alto_m, iluminada, tipo_estructura, canon_mensual, estado_base, latitud, longitud) values
    ('PA-01', 'Panamericana sur', 'Vía Panamericana, salida a Ipiales', 12, 4, true, 'tubular', 2800000, 'disponible', 1.1934, -77.2905),
    ('PA-02', 'Panamericana norte', 'Vía Panamericana, salida a Chachagüí', 12, 4, true, 'tubular', 2600000, 'disponible', 1.2442, -77.2735),
    ('CE-01', 'Avenida de los Estudiantes', 'Avenida de los Estudiantes', 8, 4, true, 'convencional', 2200000, 'disponible', 1.2260, -77.2830),
    ('CE-02', 'Centro', 'Sector centro', 6, 3, false, 'mural', 1400000, 'disponible', 1.2136, -77.2811),
    ('OR-01', 'Vía oriente', 'Vía al oriente', 10, 4, false, 'convencional', 1700000, 'mantenimiento', 1.2010, -77.2500),
    ('AE-01', 'Vía al aeropuerto', 'Vía al aeropuerto Antonio Nariño', 10, 5, true, 'tubular', 2500000, 'disponible', 1.3950, -77.2910),
    ('TE-01', 'Terminal', 'Sector terminal de transportes', 8, 3, true, 'convencional', 1900000, 'disponible', 1.2010, -77.2780)
    returning id, codigo) select array_agg(id order by codigo) into v from x; -- AE CE1 CE2 OR PA1 PA2 TE
  with x as (insert into public.clientes (nombre, documento, categoria, contacto, telefono, correo, ciudad) values
    ('Almacén Demo El Volcán', '900000001-1', 'otros', 'Marta Ejemplo', '3000000001', 'compras@volcan.example', 'Pasto'),
    ('Clínica Demo Sur', '900000002-2', 'otros', 'Luis Muestra', '3000000002', 'mercadeo@clinica.example', 'Pasto'),
    ('Universidad Demo', '900000003-3', 'otros', 'Ana Prueba', '3000000003', 'prensa@universidad.example', 'Ipiales')
    returning id, documento) select array_agg(id order by documento) into c from x;
  with x as (insert into public.proveedores (nombre, documento, categoria, contacto, telefono) values
    ('Impresos Demo', '800000001-1', 'impresion_lona', 'Carlos Ejemplo', '3010000001'),
    ('Estructuras Demo', '800000002-2', 'estructura_mantenimiento', 'Rosa Muestra', '3010000002')
    returning id, documento) select array_agg(id order by documento) into p from x;
  insert into public.vehiculos (placa, tipo, marca, modelo, soat_vence, seguro_vence, tecnomecanica_vence, impuesto_vence)
    values ('DEM001', 'camioneta', 'Marca demo', '2021', h + 1, h + 95, h + 22, h + 130) returning id into ve;
  update public.configuracion set precio_lona_m2 = 28000, precio_instalacion = 250000 where id = 1;

  k1 := private.armar_contrato(c[1], null, (h - interval '4 months')::date, 'mensual', 19, 'Cláusulas de ejemplo.',
    jsonb_build_array(jsonb_build_object('valla_id', v[5], 'meses', 6, 'canon_mensual', 2800000)), '[{"descripcion":"Impresión de lona 12 x 4 m","cantidad":48,"valor_unitario":28000}]');
  k2 := private.armar_contrato(c[2], null, (h - interval '5 months' - interval '12 days')::date, 'trimestral', 19, 'Cláusulas de ejemplo.',
    jsonb_build_array(jsonb_build_object('valla_id', v[2], 'meses', 6, 'canon_mensual', 2100000), jsonb_build_object('valla_id', v[7], 'meses', 6, 'canon_mensual', 1800000)), '[]');
  k3 := private.armar_contrato(c[3], null, h + 10, 'mensual', 19, 'Cláusulas de ejemplo.',
    jsonb_build_array(jsonb_build_object('valla_id', v[1], 'meses', 3, 'canon_mensual', 2500000)), '[]');

  -- Issue what is already due and collect most of it.
  for f in select * from public.facturas where contrato_id in (k1, k2) and fecha_emision < h order by fecha_emision loop
    update public.facturas set numero = private.siguiente_numero('FV'), emitida_en = now() where id = f.id;
    if f.fecha_emision < h - 80 then
      insert into public.pagos_clientes (factura_id, fecha, valor, referencia) values (f.id, f.fecha_emision + 2, f.total, 'Demo');
    elsif f.contrato_id = k1 and f.fecha_emision < h - 50 then
      insert into public.pagos_clientes (factura_id, fecha, valor, referencia) values (f.id, f.fecha_emision + 4, round(f.total / 2, 0), 'Demo');
    end if;
  end loop;

  insert into public.cuentas_por_pagar (proveedor_id, numero_factura, concepto, fecha, fecha_vencimiento, total, valla_id)
    values (p[1], 'D-101', 'Lona de 12 x 4 m', h - 40, h - 10, 1150000, v[5]) returning id into cu;
  insert into public.pagos_proveedores (cuenta_id, fecha, valor, referencia) values (cu, h - 15, 650000, 'Demo');
  insert into public.cuentas_por_pagar (proveedor_id, numero_factura, concepto, fecha, fecha_vencimiento, total, valla_id)
    values (p[2], 'D-202', 'Refuerzo de estructura', h - 5, h + 1, 2400000, v[4]);
  insert into public.liquidaciones (tipo_id, periodo, modo, base, tarifa, fecha_limite)
    select id, extract(year from h)::text, 'valor_unitario', 7, 350000, h + 18 from public.tipos_impuesto where nombre = 'Publicidad exterior visual';

  insert into public.cotizaciones (numero, cliente_id, modalidad, fecha, valida_hasta, estado, iva_pct, subtotal, iva, total, condiciones)
    values (private.siguiente_numero('COT'), c[3], 'completo', h, h + 15, 'enviada', 19, 9394000, 1784860, 11178860, 'Pago anticipado.') returning id into q;
  insert into public.cotizacion_items (cotizacion_id, orden, tipo, valla_id, descripcion, cantidad, meses, valor_unitario) values
    (q, 1, 'valla', v[6], 'Alquiler valla PA-02, Panamericana norte (12 x 4 m)', 1, 3, 2600000),
    (q, 2, 'impresion_lona', null, 'Impresión de lona 12 x 4 m para valla PA-02', 48, 1, 28000),
    (q, 3, 'instalacion', null, 'Instalación de lona en valla PA-02', 1, 1, 250000);
end $$;
