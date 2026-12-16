import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { crearCliente } from "./supabase/servidor";
import type { Perfil, Rol } from "./tipos";

/** Current user's profile, once per request. Sends the visitor to /login if there is no session. */
export const obtenerPerfil = cache(async (): Promise<Perfil> => {
  const supabase = await crearCliente();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  const { data: perfil, error } = await supabase.from("perfiles").select("id, nombre, email, rol, activo").eq("id", data.claims.sub).maybeSingle<Perfil>();
  if (error) throw new Error(error.message);
  if (!perfil?.activo) redirect("/login?motivo=inactivo");
  return perfil;
});

// Who may write each module. The interface uses it to hide buttons; the database enforces it (RLS).
export const PERMISOS = {
  crm: ["admin", "operador", "contabilidad"],
  operacion: ["admin", "operador"],
  finanzas: ["admin", "contabilidad"],
  admin: ["admin"],
} satisfies Record<string, Rol[]>;
export type Permiso = keyof typeof PERMISOS;

export const puede = (perfil: Perfil, permiso: Permiso) => (PERMISOS[permiso] as Rol[]).includes(perfil.rol);

export async function exigir(permiso: Permiso) {
  const perfil = await obtenerPerfil();
  if (!puede(perfil, permiso)) redirect("/");
  return perfil;
}
