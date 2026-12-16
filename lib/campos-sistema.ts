import type { Campo } from "./campos";
import { RECORDATORIOS } from "./etiquetas";

export const CAMPOS_CONFIGURACION: Campo[] = [
  { nombre: "razon_social", etiqueta: "Razón social", tipo: "texto", requerido: true },
  { nombre: "nit", etiqueta: "NIT", tipo: "texto" },
  { nombre: "representante", etiqueta: "Representante legal", tipo: "texto" },
  { nombre: "telefono", etiqueta: "Teléfono", tipo: "texto" },
  { nombre: "correo", etiqueta: "Correo", tipo: "correo" },
  { nombre: "direccion", etiqueta: "Dirección", tipo: "texto" },
  { nombre: "ciudad", etiqueta: "Ciudad", tipo: "texto" },
  { nombre: "iva_pct", etiqueta: "IVA (%)", tipo: "numero", requerido: true, max: 100, paso: "0.01" },
  { nombre: "precio_lona_m2", etiqueta: "Impresión de lona por m²", tipo: "dinero", requerido: true },
  { nombre: "precio_instalacion", etiqueta: "Instalación por valla", tipo: "dinero", requerido: true },
  { nombre: "dias_pago_factura", etiqueta: "Días para pagar una factura", tipo: "numero", requerido: true, max: 180, paso: "1", ayuda: "0 = pago anticipado el día que inicia el periodo" },
  { nombre: "dias_alerta_contrato", etiqueta: "Avisar contratos por vencer (días)", tipo: "numero", requerido: true, min: 1, max: 365, paso: "1" },
  { nombre: "dias_vigencia_cotizacion", etiqueta: "Vigencia de cotizaciones (días)", tipo: "numero", requerido: true, min: 1, max: 365, paso: "1" },
  { nombre: "dia_control_pagos", etiqueta: "Día del control mensual de pagos", tipo: "numero", requerido: true, min: 1, max: 28, paso: "1" },
  { nombre: "condiciones_cotizacion", etiqueta: "Condiciones de las cotizaciones", tipo: "area", ancho: true },
  { nombre: "condiciones_contrato", etiqueta: "Cláusulas de los contratos", tipo: "area", ancho: true },
];

export const CAMPOS_RECORDATORIO: Campo[] = [
  { nombre: "tipo", etiqueta: "Tipo", tipo: "seleccion", opciones: RECORDATORIOS, inicial: "control_pagos" },
  { nombre: "titulo", etiqueta: "Qué hay que hacer", tipo: "texto", requerido: true },
  { nombre: "fecha_objetivo", etiqueta: "Fecha límite", tipo: "fecha", requerido: true, ayuda: "El aviso sale un día antes" },
  { nombre: "notas", etiqueta: "Notas", tipo: "texto" },
];
