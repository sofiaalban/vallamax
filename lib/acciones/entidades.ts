"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { validarCampos } from "@/lib/campos";
import { ENTIDADES, esEntidad } from "@/lib/entidades";
import { mensajeError } from "@/lib/errores";
import { programarSync } from "@/lib/google/sincronizar";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { EstadoForm } from "@/lib/tipos";

const SIN_PERMISO = "Tu rol no permite hacer esta operación.";

/** Creates (id = null) or updates any record described in lib/entidades.ts. */
export async function guardarEntidad(clave: string, id: string | null, _previo: EstadoForm, formulario: FormData): Promise<EstadoForm> {
  if (!esEntidad(clave)) return { error: "Registro desconocido." };
  const e = ENTIDADES[clave];
  if (!puede(await obtenerPerfil(), e.permiso)) return { error: SIN_PERMISO };
  const { datos, errores } = validarCampos(e.campos, formulario);
  if (errores) return { error: "Revisa los campos marcados.", campos: errores };
  if (clave === "cuentas-por-pagar" && String(datos.fecha_vencimiento) < String(datos.fecha)) {
    return { error: "Revisa los campos marcados.", campos: { fecha_vencimiento: "No puede ser anterior a la fecha de la factura." } };
  }

  const supabase = await crearCliente();
  const tabla = supabase.from(e.tabla);
  const { data, error } = await (id ? tabla.update(datos).eq("id", id) : tabla.insert(datos)).select("id");
  if (error) return { error: mensajeError(error) };
  // RLS does not raise an error on update: it simply matches no rows.
  if (!data.length) return { error: SIN_PERMISO };
  programarSync();
  revalidatePath("/", "layout");
  redirect(`${e.ruta}/${data[0].id}`);
}

const BORRABLES: Record<string, string | null> = {
  clientes: "/clientes", proveedores: "/proveedores", vehiculos: "/vehiculos", vallas: "/vallas", cuentas_por_pagar: "/cuentas-por-pagar",
  liquidaciones: "/impuestos", proveedor_cuentas: null, pagos_clientes: null, pagos_proveedores: null, // null = stay on the page
};

export async function eliminar(tabla: string, id: string): Promise<EstadoForm> {
  if (!Object.hasOwn(BORRABLES, tabla)) return { error: "Registro desconocido." };
  if (!puede(await obtenerPerfil(), "admin")) return { error: "Solo un administrador puede eliminar." };
  const supabase = await crearCliente();
  const { data, error } = await supabase.from(tabla).delete().eq("id", id).select("id");
  if (error) return { error: mensajeError(error) };
  if (!data.length) return { error: "El registro ya no existe." };
  programarSync();
  revalidatePath("/", "layout");
  const destino = BORRABLES[tabla];
  if (destino) redirect(destino);
  return { ok: "Eliminado." };
}
