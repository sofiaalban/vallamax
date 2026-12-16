import type { Categoria, ModoTarifa, Modalidad, Periodicidad, Rol, TipoItem, TipoRecordatorio } from "./tipos";

// Text shown for each database value.
export const ROLES: Record<Rol, string> = { admin: "Administrador", operador: "Operador", contabilidad: "Contabilidad" };
export const CATEGORIAS: Record<Categoria, string> = {
  impresion_lona: "Impresión y lona", estructura_mantenimiento: "Estructura y mantenimiento",
  transporte_vehiculos: "Transporte y vehículos", impuestos_tramites: "Impuestos y trámites", otros: "Otros",
};
export const MODALIDADES: Record<Modalidad, string> = {
  completo: "Todo: alquiler, impresión e instalación", alquiler: "Solo alquiler de valla", impresion: "Solo impresión de lona",
};
export const TIPOS_ITEM: Record<TipoItem, string> = { valla: "Alquiler", impresion_lona: "Impresión de lona", instalacion: "Instalación", otro: "Otro servicio" };
export const PERIODICIDADES: Record<Periodicidad, string> = {
  mensual: "Mensual", bimestral: "Bimestral", trimestral: "Trimestral", semestral: "Semestral", anual: "Anual", unico: "Un solo pago",
};
export const MESES_PERIODO: Record<Periodicidad, number | null> = { mensual: 1, bimestral: 2, trimestral: 3, semestral: 6, anual: 12, unico: null };
export const METODOS: Record<string, string> = {
  transferencia: "Transferencia", efectivo: "Efectivo", consignacion: "Consignación", cheque: "Cheque", tarjeta: "Tarjeta", pse: "PSE",
  retencion: "Retención practicada", otro: "Otro",
};
export const MODOS: Record<ModoTarifa, string> = { porcentaje: "Porcentaje (%)", por_mil: "Por mil (‰)", valor_unitario: "Valor por unidad ($)" };
export const ESTRUCTURAS: Record<string, string> = {
  tubular: "Tubular", convencional: "Convencional", mural: "Mural o fachada", cubierta: "Sobre cubierta", pantalla: "Pantalla digital", otra: "Otra",
};
export const RECORDATORIOS: Record<TipoRecordatorio, string> = {
  control_pagos: "Control general de pagos", pago_proveedor: "Pago a proveedor", emitir_factura: "Emitir factura",
  vencimiento_contrato: "Vencimiento de contrato", cobro_factura: "Cobro de factura", impuesto_municipal: "Impuesto municipal",
  soat: "SOAT", seguro_vehicular: "Seguro a terceros o póliza", tecnomecanica: "Técnico-mecánica",
  solicitud_liquidacion: "Solicitud de liquidación", certificado_pago: "Certificado de pago",
};
export const CERTIFICADOS: Record<string, string> = { no_requiere: "No requiere", por_solicitar: "Por solicitar", solicitado: "Solicitado", recibido: "Recibido" };

/** Labels and tone for every state badge. The text always carries the meaning; color only helps. */
export type Tono = "verde" | "amarillo" | "rojo" | "azul" | "gris";
export const ESTADOS: Record<string, [string, Tono]> = {
  disponible: ["Disponible", "verde"], alquilada: ["Alquilada", "azul"], mantenimiento: ["Mantenimiento", "amarillo"], reservada: ["Reservada", "amarillo"],
  inactiva: ["Inactiva", "gris"], borrador: ["Borrador", "gris"], enviada: ["Enviada", "azul"], aprobada: ["Aprobada", "verde"], rechazada: ["Rechazada", "rojo"],
  vencida: ["Vencida", "rojo"], programado: ["Programado", "gris"], vigente: ["Vigente", "verde"], por_vencer: ["Por vencer", "amarillo"],
  finalizado: ["Finalizado", "gris"], cancelado: ["Cancelado", "rojo"], programada: ["Programada", "gris"], pendiente: ["Pendiente", "azul"],
  parcial: ["Pago parcial", "amarillo"], pagada: ["Pagada", "verde"], anulada: ["Anulada", "gris"], anulado: ["Anulado", "gris"], activo: ["Activo", "verde"],
  inactivo: ["Inactivo", "gris"], calculada: ["Calculada", "gris"], pendiente_pago: ["Pendiente de pago", "azul"],
  hecho: ["Hecho", "verde"], resuelto: ["Resuelto", "verde"], descartado: ["Descartado", "gris"],
};
export const estados = (...claves: string[]) => Object.fromEntries(claves.map((c) => [c, ESTADOS[c][0]]));
