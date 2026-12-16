// Shapes of the rows the app reads. They mirror the tables and views in supabase/migrations.

export type Rol = "admin" | "operador" | "contabilidad";
export type Categoria = "impresion_lona" | "estructura_mantenimiento" | "transporte_vehiculos" | "impuestos_tramites" | "otros";
export type EstadoValla = "disponible" | "alquilada" | "mantenimiento" | "reservada" | "inactiva";
export type EstadoCotizacion = "borrador" | "enviada" | "aprobada" | "rechazada" | "vencida";
export type Modalidad = "alquiler" | "impresion" | "completo";
export type TipoItem = "valla" | "impresion_lona" | "instalacion" | "otro";
export type Periodicidad = "mensual" | "bimestral" | "trimestral" | "semestral" | "anual" | "unico";
export type ModoTarifa = "porcentaje" | "por_mil" | "valor_unitario";
export type TipoRecordatorio =
  | "control_pagos" | "pago_proveedor" | "emitir_factura" | "vencimiento_contrato" | "cobro_factura"
  | "impuesto_municipal" | "soat" | "seguro_vehicular" | "tecnomecanica" | "solicitud_liquidacion" | "certificado_pago";

export interface Perfil { id: string; nombre: string; email: string; rol: Rol; activo: boolean }

export interface Configuracion {
  razon_social: string; nit: string; representante: string; direccion: string; ciudad: string; telefono: string; correo: string;
  iva_pct: number; precio_lona_m2: number; precio_instalacion: number; dias_pago_factura: number; dias_alerta_contrato: number;
  dias_vigencia_cotizacion: number; dia_control_pagos: number; condiciones_cotizacion: string; condiciones_contrato: string;
}

export interface Tercero {
  id: string; nombre: string; documento: string; categoria: Categoria; contacto: string; telefono: string; correo: string;
  direccion: string; ciudad: string; notas: string; activo: boolean;
}
export interface CuentaBancaria { id: string; banco: string; tipo_cuenta: string; numero: string; titular: string }

export interface Vehiculo {
  id: string; placa: string; tipo: string; marca: string; modelo: string; soat_vence: string | null; seguro_tipo: "terceros" | "todo_riesgo";
  seguro_vence: string | null; tecnomecanica_vence: string | null; impuesto_vence: string | null; notas: string; activo: boolean;
}

export interface Valla {
  id: string; codigo: string; nombre: string; ubicacion: string; referencia: string; latitud: number | null; longitud: number | null;
  ancho_m: number; alto_m: number; iluminada: boolean; tipo_estructura: string; canon_mensual: number; estado_base: EstadoValla; notas: string;
  area_m2: number; estado: EstadoValla; cliente_id: string | null; cliente: string | null; contrato_id: string | null; contrato: string | null;
  alquilada_hasta: string | null; dias_para_vencer: number | null; por_vencer: boolean; proximo_inicio: string | null;
}

export interface Cotizacion {
  id: string; numero: string; cliente_id: string; cliente: string; modalidad: Modalidad; fecha: string; valida_hasta: string;
  estado: EstadoCotizacion; estado_base: EstadoCotizacion; iva_pct: number; subtotal: number; iva: number; total: number; condiciones: string;
  contrato_id: string | null; contrato: string | null; factura_id: string | null;
}
export interface CotizacionItem {
  id: string; tipo: TipoItem; valla_id: string | null; descripcion: string; cantidad: number; meses: number; valor_unitario: number; total: number;
}

export type EstadoContrato = "programado" | "vigente" | "por_vencer" | "finalizado" | "cancelado";
export interface Contrato {
  id: string; numero: string; cliente_id: string; cliente: string; cotizacion_id: string | null; cotizacion: string | null; fecha_inicio: string;
  fecha_fin: string; meses: number; periodicidad: Periodicidad; iva_pct: number; valor_total: number; condiciones: string; firmado_en: string | null;
  cancelado_en: string | null; motivo_cancelacion: string; estado: EstadoContrato; dias_para_vencer: number; vallas: string | null;
}
export interface Alquiler {
  id: string; contrato_id: string; contrato: string; cliente_id: string; cliente: string; valla_id: string; codigo: string; valla: string;
  fecha_inicio: string; fecha_fin: string; meses: number; canon_mensual: number; periodicidad: Periodicidad; estado: string;
}

export type EstadoFactura = "programada" | "pendiente" | "parcial" | "pagada" | "vencida" | "anulada";
export interface Factura {
  id: string; numero: string | null; cliente_id: string; cliente: string; documento: string; contrato_id: string | null; contrato: string | null;
  periodo_num: number | null; periodo_inicio: string | null; periodo_fin: string | null; fecha_emision: string; fecha_vencimiento: string;
  subtotal: number; iva_pct: number; iva: number; total: number; pagado: number; saldo: number; notas: string; motivo_anulacion: string;
  estado: EstadoFactura; dias_mora: number;
}
export interface FacturaItem { id: string; descripcion: string; cantidad: number; valor_unitario: number; total: number }
export interface Pago { id: string; fecha: string; valor: number; metodo: string; referencia: string; nota: string }

export interface CuentaPorPagar {
  id: string; proveedor_id: string; proveedor: string; documento: string; numero_factura: string; concepto: string; valla_id: string | null;
  vehiculo_id: string | null; fecha: string; fecha_vencimiento: string; total: number; pagado: number; saldo: number; notas: string;
  estado: "pendiente" | "parcial" | "pagada" | "vencida"; dias_mora: number;
}

export interface TipoImpuesto { id: string; nombre: string; modo: ModoTarifa; tarifa: number; activo: boolean }
export interface Liquidacion {
  id: string; tipo_id: string; tipo: string; periodo: string; valla_id: string | null; valla: string | null; vehiculo_id: string | null; vehiculo: string | null;
  modo: ModoTarifa; base: number; tarifa: number; ajuste: number; valor: number; fecha_limite: string; estado: "calculada" | "pendiente_pago" | "pagada";
  fecha_pago: string | null; metodo: string | null; referencia: string; certificado: "no_requiere" | "por_solicitar" | "solicitado" | "recibido";
  certificado_fecha: string | null; notas: string; vencida: boolean;
}

export interface Recordatorio {
  id: string; tipo: TipoRecordatorio; titulo: string; notas: string; fecha_objetivo: string; fecha_aviso: string; origen: string | null; enlace: string;
  estado: "pendiente" | "hecho" | "resuelto" | "descartado"; sync_estado: "pendiente" | "sincronizado" | "error"; sync_intentos: number;
  sync_error: string | null; google_event_id: string | null; updated_at: string;
}

export interface CarteraCliente {
  cliente_id: string; cliente: string; documento: string; facturas: number; saldo: number; al_dia: number; mora_30: number; mora_60: number;
  mora_mas: number; dias_mora: number;
}

/** What every form action returns. */
export interface EstadoForm { ok?: string; error?: string; campos?: Record<string, string> }
