"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type Campo, validarCampos } from "@/lib/campos";
import { CAMPOS_CONFIGURACION, CAMPOS_RECORDATORIO } from "@/lib/campos-sistema";
import { mensajeError } from "@/lib/errores";
import { programarSync, sincronizar } from "@/lib/google/sincronizar";
import { exigir, obtenerPerfil } from "@/lib/sesion";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearCliente } from "@/lib/supabase/servidor";
import type { EstadoForm } from "@/lib/tipos";

const REVISAR = "Revisa los campos marcados.";

export async function ingresar(_previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  const supabase = await crearCliente();
  const { error } = await supabase.auth.signInWithPassword({ email: String(f.get("correo") ?? "").trim(), password: String(f.get("clave") ?? "") });
  if (error) {
    if (error.status === 429) return { error: "Demasiados intentos. Espera unos minutos." };
    return { error: error.status && error.status < 500 ? "El correo o la contraseña no coinciden." : "No hay conexión con el servidor. Intenta de nuevo." };
  }
  redirect("/");
}

export async function salir() {
  const supabase = await crearCliente();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function guardarConfiguracion(_previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("admin");
  const { datos, errores } = validarCampos(CAMPOS_CONFIGURACION, f);
  if (errores) return { error: REVISAR, campos: errores };
  const supabase = await crearCliente();
  const { error } = await supabase.from("configuracion").update(datos).eq("id", 1);
  if (error) return { error: mensajeError(error) };
  programarSync();
  revalidatePath("/", "layout");
  return { ok: "Datos guardados." };
}

// ───────────── Users ─────────────
const ROL: Campo = { nombre: "rol", etiqueta: "Rol", tipo: "seleccion", opciones: { admin: "", operador: "", contabilidad: "" } };
const clave = z.string().min(10, "La contraseña necesita al menos 10 caracteres.").max(72, "La contraseña es demasiado larga.");

export async function crearUsuario(_previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("admin"); // must come before using the admin client
  const { datos, errores } = validarCampos([
    { nombre: "nombre", etiqueta: "", tipo: "texto", requerido: true }, { nombre: "correo", etiqueta: "", tipo: "correo", requerido: true }, ROL], f);
  if (errores) return { error: REVISAR, campos: errores };
  const c = clave.safeParse(f.get("clave"));
  if (!c.success) return { error: REVISAR, campos: { clave: c.error.issues[0].message } };
  const { error } = await crearClienteAdmin().auth.admin.createUser({
    email: String(datos.correo), password: c.data, email_confirm: true,
    user_metadata: { nombre: datos.nombre }, app_metadata: { rol: datos.rol }, // the database trigger reads the role from here
  });
  if (error) return { error: error.code === "email_exists" ? "Ya existe un usuario con ese correo." : `No se pudo crear: ${error.message}` };
  revalidatePath("/configuracion");
  return { ok: "Usuario creado. Entrégale la contraseña y pídele que la cambie." };
}

export async function editarUsuario(id: string, _previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("admin");
  const { datos, errores } = validarCampos([{ nombre: "nombre", etiqueta: "", tipo: "texto", requerido: true }, ROL, { nombre: "activo", etiqueta: "", tipo: "casilla" }], f);
  if (errores) return { error: REVISAR, campos: errores };
  const nueva = String(f.get("clave") ?? "");
  const c = clave.safeParse(nueva);
  if (nueva && !c.success) return { error: REVISAR, campos: { clave: c.error.issues[0].message } };
  const supabase = await crearCliente();
  const { error } = await supabase.from("perfiles").update(datos).eq("id", id);
  if (error) return { error: mensajeError(error) };
  if (nueva) {
    const { error: e } = await crearClienteAdmin().auth.admin.updateUserById(id, { password: nueva });
    if (e) return { error: `No se pudo cambiar la contraseña: ${e.message}` };
  }
  revalidatePath("/configuracion");
  return { ok: "Usuario guardado." };
}

export async function cambiarMiClave(_previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  const perfil = await obtenerPerfil();
  const c = clave.safeParse(f.get("nueva"));
  if (!c.success) return { error: REVISAR, campos: { nueva: c.error.issues[0].message } };
  const supabase = await crearCliente();
  // Ask for the current password, so an unlocked computer is not enough to take over the account.
  const { error: mala } = await supabase.auth.signInWithPassword({ email: perfil.email, password: String(f.get("actual") ?? "") });
  if (mala) return { error: REVISAR, campos: { actual: "No es tu contraseña actual." } };
  const { error } = await supabase.auth.updateUser({ password: c.data });
  return error ? { error: `No se pudo cambiar: ${error.message}` } : { ok: "Contraseña cambiada." };
}

// ───────────── Reminders ─────────────
export async function crearRecordatorio(_previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("crm");
  const { datos, errores } = validarCampos(CAMPOS_RECORDATORIO, f);
  if (errores) return { error: REVISAR, campos: errores };
  const supabase = await crearCliente();
  const { error } = await supabase.from("recordatorios").insert(datos);
  if (error) return { error: mensajeError(error) };
  programarSync();
  revalidatePath("/recordatorios");
  return { ok: "Recordatorio creado." };
}

export async function cambiarRecordatorio(id: string, estado: "pendiente" | "hecho" | "descartado"): Promise<EstadoForm> {
  await exigir("crm");
  const supabase = await crearCliente();
  const { error } = await supabase.from("recordatorios").update({ estado }).eq("id", id);
  if (error) return { error: mensajeError(error) };
  programarSync();
  revalidatePath("/", "layout");
  return { ok: "Actualizado." };
}

export async function sincronizarAhora(): Promise<EstadoForm> {
  await exigir("crm");
  const admin = crearClienteAdmin();
  const { error } = await admin.rpc("refrescar_recordatorios");
  if (error) return { error: mensajeError(error) };
  // Pressing the button also gives another chance to the ones that had run out of attempts.
  await admin.from("recordatorios").update({ sync_intentos: 0, sync_proximo: new Date().toISOString() }).eq("sync_estado", "error");
  const r = await sincronizar();
  revalidatePath("/recordatorios");
  if (r.estado === "sin_conexion") return { error: "Google Calendar no está conectado." };
  if (r.estado === "error_conexion") return { error: r.error };
  return r.fallidos ? { error: `${r.sincronizados} sincronizados y ${r.fallidos} con error. Se reintentan solos.` } : { ok: r.sincronizados ? `${r.sincronizados} sincronizados.` : "Todo estaba al día." };
}

export async function desconectarGoogle(): Promise<EstadoForm> {
  await exigir("admin");
  const { error } = await crearClienteAdmin().from("google_conexion").update({ refresh_token_cifrado: null, conectado_en: null, ultimo_error: null }).eq("id", 1);
  if (error) return { error: mensajeError(error) };
  revalidatePath("/configuracion");
  return { ok: "Cuenta desconectada. Los eventos ya creados siguen en el calendario." };
}
