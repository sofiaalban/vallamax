interface ErrorPg { code?: string; message: string; details?: string | null }

const RESTRICCIONES: Record<string, string> = {
  alquileres_sin_cruce: "Esa valla ya está alquilada o reservada en esas fechas.",
  facturas_pago_maximo: "El abono supera el saldo de la factura.",
  cuentas_pago_maximo: "Los pagos superan el valor de la obligación.",
  clientes_documento_key: "Ya existe un cliente con ese NIT o documento.",
  proveedores_documento_key: "Ya existe un proveedor con ese NIT o documento.",
  vehiculos_placa_key: "Ya existe un vehículo con esa placa.",
  vallas_codigo_key: "Ya existe una valla con ese código.",
  facturas_numero_key: "Ya existe una factura con ese número.",
  tipos_impuesto_nombre_key: "Ya existe un impuesto con ese nombre.",
};

/** Turns a database error into something the staff can act on. The original goes to the server log. */
export function mensajeError(e: ErrorPg): string {
  if (e.code === "P0001") return e.message; // raised on purpose by our own functions
  for (const [nombre, texto] of Object.entries(RESTRICCIONES)) if (e.message.includes(nombre)) return texto;
  console.error("[base de datos]", e.code, e.message);
  switch (e.code) {
    case "42501": return "Tu rol no permite hacer esta operación.";
    case "23503": return "Tiene registros asociados, por eso no se puede eliminar.";
    case "23505": return "Ya existe un registro con esos datos.";
    case "23514": case "22007": case "22008": return "Hay un dato fuera de rango. Revisa fechas y valores.";
    default: return "No se pudo guardar. Intenta de nuevo.";
  }
}
