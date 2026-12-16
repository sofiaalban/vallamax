import "server-only";
import type { VallaCatalogo } from "@/components/editores";
import type { Campo } from "./campos";
import { type Opcion, opciones, todas } from "./datos";
import { crearCliente } from "./supabase/servidor";

/** Loads only the option lists that a form needs. */
export async function opcionesDe(campos: Campo[]): Promise<Record<string, Opcion[]>> {
  const relaciones = [...new Set(campos.flatMap((c) => c.relacion ?? []))];
  return Object.fromEntries(await Promise.all(relaciones.map(async (r) => [r, await opciones(r)] as const)));
}

export async function catalogoVallas(): Promise<VallaCatalogo[]> {
  const db = await crearCliente();
  return todas<VallaCatalogo>(() => db.from("v_vallas").select("id, codigo, nombre, ancho_m, alto_m, canon_mensual, estado").neq("estado", "inactiva").order("codigo"));
}
