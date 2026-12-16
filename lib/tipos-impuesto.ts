import "server-only";
import { filas } from "./datos";
import { crearCliente } from "./supabase/servidor";
import type { TipoImpuesto } from "./tipos";

export async function tiposImpuesto() {
  const db = await crearCliente();
  return filas<TipoImpuesto>(db.from("tipos_impuesto").select("*").order("nombre"));
}
