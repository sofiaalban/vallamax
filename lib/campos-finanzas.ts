import type { Campo } from "./campos";
import { METODOS, MODOS } from "./etiquetas";

export const CAMPOS_PAGO: Campo[] = [
  { nombre: "fecha", etiqueta: "Fecha", tipo: "fecha", requerido: true, inicial: "hoy" },
  { nombre: "valor", etiqueta: "Valor", tipo: "dinero", requerido: true, min: 1 },
  { nombre: "metodo", etiqueta: "Método", tipo: "seleccion", opciones: METODOS, inicial: "transferencia" },
  { nombre: "referencia", etiqueta: "Referencia", tipo: "texto" },
  { nombre: "nota", etiqueta: "Comprobante o nota", tipo: "texto", ancho: true },
];

export const CAMPOS_LIQUIDACION: Campo[] = [
  { nombre: "tipo_id", etiqueta: "Impuesto", tipo: "seleccion", relacion: "vallas", requerido: true },
  { nombre: "periodo", etiqueta: "Periodo", tipo: "texto", requerido: true },
  { nombre: "modo", etiqueta: "Forma de cálculo", tipo: "seleccion", opciones: MODOS },
  { nombre: "base", etiqueta: "Base", tipo: "numero", requerido: true },
  { nombre: "tarifa", etiqueta: "Tarifa", tipo: "numero", requerido: true },
  { nombre: "ajuste", etiqueta: "Sanciones o descuentos", tipo: "numero", min: -99_999_999_999 },
  { nombre: "fecha_limite", etiqueta: "Fecha límite", tipo: "fecha", requerido: true },
  { nombre: "valla_id", etiqueta: "Valla relacionada", tipo: "seleccion", relacion: "vallas" },
  { nombre: "vehiculo_id", etiqueta: "Vehículo relacionado", tipo: "seleccion", relacion: "vehiculos" },
  { nombre: "notas", etiqueta: "Notas", tipo: "area" },
];

export const CAMPOS_PAGO_IMPUESTO: Campo[] = [
  { nombre: "fecha_pago", etiqueta: "Fecha de pago", tipo: "fecha", requerido: true, inicial: "hoy" },
  { nombre: "metodo", etiqueta: "Método", tipo: "seleccion", opciones: METODOS, inicial: "pse" },
  { nombre: "referencia", etiqueta: "Referencia", tipo: "texto" },
  { nombre: "certificado_fecha", etiqueta: "Solicitar certificado el", tipo: "fecha", ayuda: "Vacío si no lo necesitas" },
];
