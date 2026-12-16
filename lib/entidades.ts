import type { Campo } from "./campos";
import { CATEGORIAS, ESTRUCTURAS } from "./etiquetas";
import type { Permiso } from "./sesion";

/** Records that are a single table: one definition gives them create, edit and delete. */
export interface Entidad {
  tabla: string; ruta: string; singular: string; nuevo: string; permiso: Permiso; titulo: string; campos: Campo[];
}

const tercero: Campo[] = [
  { nombre: "nombre", etiqueta: "Razón social o nombre", tipo: "texto", requerido: true },
  { nombre: "documento", etiqueta: "NIT o documento", tipo: "texto", requerido: true },
  { nombre: "categoria", etiqueta: "Categoría", tipo: "seleccion", opciones: CATEGORIAS, inicial: "otros" },
  { nombre: "contacto", etiqueta: "Contacto principal", tipo: "texto" },
  { nombre: "telefono", etiqueta: "Teléfono", tipo: "texto" },
  { nombre: "correo", etiqueta: "Correo", tipo: "correo" },
  { nombre: "direccion", etiqueta: "Dirección", tipo: "texto" },
  { nombre: "ciudad", etiqueta: "Ciudad", tipo: "texto", inicial: "Pasto" },
  { nombre: "notas", etiqueta: "Notas", tipo: "area", ancho: true },
  { nombre: "activo", etiqueta: "Activo", tipo: "casilla", inicial: true },
];

export type ClaveEntidad = "clientes" | "proveedores" | "vehiculos" | "vallas" | "cuentas-por-pagar";

export const ENTIDADES: Record<ClaveEntidad, Entidad> = {
  clientes: { tabla: "clientes", ruta: "/clientes", singular: "cliente", nuevo: "Nuevo cliente", titulo: "nombre", permiso: "crm", campos: tercero },
  proveedores: { tabla: "proveedores", ruta: "/proveedores", singular: "proveedor", nuevo: "Nuevo proveedor", titulo: "nombre", permiso: "crm", campos: tercero },
  vehiculos: {
    tabla: "vehiculos", ruta: "/vehiculos", singular: "vehículo", nuevo: "Nuevo vehículo", titulo: "placa", permiso: "operacion",
    campos: [
      { nombre: "placa", etiqueta: "Placa", tipo: "texto", requerido: true, mayusculas: true },
      { nombre: "tipo", etiqueta: "Tipo", tipo: "seleccion", inicial: "camioneta", opciones: { camioneta: "Camioneta", camion: "Camión", grua: "Grúa", automovil: "Automóvil", motocicleta: "Motocicleta", otro: "Otro" } },
      { nombre: "marca", etiqueta: "Marca", tipo: "texto" },
      { nombre: "modelo", etiqueta: "Modelo o año", tipo: "texto" },
      { nombre: "soat_vence", etiqueta: "Vence SOAT", tipo: "fecha" },
      { nombre: "tecnomecanica_vence", etiqueta: "Vence técnico-mecánica", tipo: "fecha" },
      { nombre: "seguro_tipo", etiqueta: "Tipo de seguro", tipo: "seleccion", opciones: { terceros: "A terceros", todo_riesgo: "Todo riesgo" }, inicial: "terceros" },
      { nombre: "seguro_vence", etiqueta: "Vence seguro", tipo: "fecha" },
      { nombre: "impuesto_vence", etiqueta: "Vence impuesto municipal", tipo: "fecha" },
      { nombre: "notas", etiqueta: "Notas", tipo: "area", ancho: true },
      { nombre: "activo", etiqueta: "En operación (genera recordatorios)", tipo: "casilla", inicial: true },
    ],
  },
  vallas: {
    tabla: "vallas", ruta: "/vallas", singular: "valla", nuevo: "Nueva valla", titulo: "codigo", permiso: "operacion",
    campos: [
      { nombre: "codigo", etiqueta: "Código", tipo: "texto", requerido: true, mayusculas: true },
      { nombre: "nombre", etiqueta: "Nombre", tipo: "texto", requerido: true, ayuda: "Como la llaman en la empresa" },
      { nombre: "ubicacion", etiqueta: "Ubicación", tipo: "texto", ancho: true, ayuda: "Dirección o vía y kilómetro" },
      { nombre: "referencia", etiqueta: "Punto de referencia", tipo: "texto", ancho: true },
      { nombre: "ancho_m", etiqueta: "Ancho (m)", tipo: "numero", requerido: true, min: 0.1, max: 100, paso: "0.01" },
      { nombre: "alto_m", etiqueta: "Alto (m)", tipo: "numero", requerido: true, min: 0.1, max: 100, paso: "0.01" },
      { nombre: "tipo_estructura", etiqueta: "Estructura", tipo: "seleccion", opciones: ESTRUCTURAS, inicial: "tubular" },
      { nombre: "canon_mensual", etiqueta: "Canon mensual sin IVA", tipo: "dinero", requerido: true },
      { nombre: "latitud", etiqueta: "Latitud", tipo: "numero", min: -90, max: 90, paso: "0.000001", ayuda: "Ejemplo: 1.2136" },
      { nombre: "longitud", etiqueta: "Longitud", tipo: "numero", min: -180, max: 180, paso: "0.000001", ayuda: "Ejemplo: -77.2811" },
      { nombre: "estado_base", etiqueta: "Estado operativo", tipo: "seleccion", inicial: "disponible", ayuda: "«Alquilada» se activa sola con el contrato", opciones: { disponible: "Disponible", reservada: "Reservada", mantenimiento: "En mantenimiento", inactiva: "Inactiva" } },
      { nombre: "iluminada", etiqueta: "Tiene iluminación", tipo: "casilla" },
      { nombre: "notas", etiqueta: "Notas", tipo: "area", ancho: true },
    ],
  },
  "cuentas-por-pagar": {
    tabla: "cuentas_por_pagar", ruta: "/cuentas-por-pagar", singular: "obligación", nuevo: "Nueva cuenta por pagar", titulo: "concepto", permiso: "finanzas",
    campos: [
      { nombre: "proveedor_id", etiqueta: "Proveedor", tipo: "seleccion", relacion: "proveedores", requerido: true },
      { nombre: "numero_factura", etiqueta: "Factura del proveedor", tipo: "texto" },
      { nombre: "concepto", etiqueta: "Concepto", tipo: "texto", requerido: true, ancho: true },
      { nombre: "fecha", etiqueta: "Fecha de la factura", tipo: "fecha", requerido: true, inicial: "hoy" },
      { nombre: "fecha_vencimiento", etiqueta: "Fecha de vencimiento", tipo: "fecha", requerido: true },
      { nombre: "total", etiqueta: "Valor total", tipo: "dinero", requerido: true, min: 1 },
      { nombre: "valla_id", etiqueta: "Valla relacionada", tipo: "seleccion", relacion: "vallas" },
      { nombre: "vehiculo_id", etiqueta: "Vehículo relacionado", tipo: "seleccion", relacion: "vehiculos" },
      { nombre: "notas", etiqueta: "Notas", tipo: "area", ancho: true },
    ],
  },
};

export const esEntidad = (v: string): v is ClaveEntidad => Object.hasOwn(ENTIDADES, v);
