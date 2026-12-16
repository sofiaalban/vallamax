import "server-only";
import { after } from "next/server";
import { hoy as hoyPasto } from "@/lib/formato";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import type { Recordatorio } from "@/lib/tipos";
import { borrarEvento, cuentaServicioConfigurada, ErrorGoogle, guardarEvento, oauthConfigurado, tokenCuentaServicio, tokenDesdeRefresh } from "./calendario";
import { descifrar } from "./cifrado";

export const MAX_INTENTOS = 8;

export interface Resultado { estado: "sin_conexion" | "ok" | "error_conexion"; sincronizados: number; fallidos: number; error?: string }

/** The storage the sync needs. Separated so the logic can be tested without Supabase. */
export interface Almacen {
  pendientes(limite: number): Promise<Recordatorio[]>;
  guardar(r: Recordatorio, cambios: Record<string, unknown>): Promise<void>;
}

/** Waits 5, 10, 20... minutes, up to a day, before trying a failed event again. */
export const proximoIntento = (intentos: number, ahora = Date.now()) => new Date(ahora + Math.min(5 * 2 ** (intentos - 1), 1440) * 60_000).toISOString();

/** Brings Google Calendar in line with the queued reminders. */
export async function procesar(almacen: Almacen, token: string, limite: number, hoy = hoyPasto()): Promise<Omit<Resultado, "estado">> {
  let sincronizados = 0;
  let fallidos = 0;
  for (const r of await almacen.pendientes(limite)) {
    try {
      let evento = r.google_event_id;
      if (r.estado === "pendiente") {
        // An overdue reminder stays in the app's list; there is nothing left to announce a day before.
        if (r.fecha_objetivo >= hoy) evento = await guardarEvento(token, r, hoy);
      } else if (evento) {
        await borrarEvento(token, evento);
        evento = null;
      }
      await almacen.guardar(r, { google_event_id: evento, sync_estado: "sincronizado", sync_error: null, sync_intentos: 0, sincronizado_en: new Date().toISOString() });
      sincronizados++;
    } catch (e) {
      // A connection problem would make all of them fail: stop here without using up their attempts.
      if (e instanceof ErrorGoogle && e.alcance === "conexion") throw e;
      fallidos++;
      const intentos = r.sync_intentos + 1;
      await almacen.guardar(r, { sync_estado: "error", sync_error: e instanceof Error ? e.message : String(e), sync_intentos: intentos, sync_proximo: proximoIntento(intentos) });
    }
  }
  return { sincronizados, fallidos };
}

function almacenSupabase(db: ReturnType<typeof crearClienteAdmin>): Almacen {
  return {
    async pendientes(limite) {
      const { data, error } = await db.from("recordatorios").select("*").neq("sync_estado", "sincronizado")
        .lt("sync_intentos", MAX_INTENTOS).lte("sync_proximo", new Date().toISOString()).order("fecha_objetivo").limit(limite);
      if (error) throw new Error(error.message);
      return data as Recordatorio[];
    },
    async guardar(r, cambios) {
      // If someone edited the reminder meanwhile, updated_at no longer matches and it stays queued.
      const { data, error } = await db.from("recordatorios").update(cambios).eq("id", r.id).eq("updated_at", r.updated_at).select("id");
      if (error) throw new Error(error.message);
      if (data.length === 0 && "google_event_id" in cambios) {
        // The event does exist in Google: remember it, so it can still be deleted later.
        await db.from("recordatorios").update({ google_event_id: cambios.google_event_id }).eq("id", r.id);
      }
    },
  };
}

export async function sincronizar(limite = 40): Promise<Resultado> {
  const db = crearClienteAdmin();
  const nada = { sincronizados: 0, fallidos: 0 };
  const { data: conexion, error } = await db.from("google_conexion").select("refresh_token_cifrado").eq("id", 1).maybeSingle();
  if (error) throw new Error(error.message);
  const servicio = cuentaServicioConfigurada();
  if (!servicio && !(oauthConfigurado() && conexion?.refresh_token_cifrado)) return { estado: "sin_conexion", ...nada };
  try {
    const token = servicio ? await tokenCuentaServicio() : await tokenDesdeRefresh(descifrar(conexion!.refresh_token_cifrado));
    const r = await procesar(almacenSupabase(db), token, limite);
    await db.from("google_conexion").update({ ultimo_error: null, ultima_sync: new Date().toISOString() }).eq("id", 1);
    return { estado: "ok", ...r };
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : String(e);
    console.error("[google calendar]", mensaje);
    // A revoked permission never recovers by itself: forget it so the panel asks to connect again.
    const revocado = !servicio && e instanceof ErrorGoogle && e.codigo === "invalid_grant";
    await db.from("google_conexion").update({ ultimo_error: mensaje, ...(revocado && { refresh_token_cifrado: null }) }).eq("id", 1);
    return { estado: "error_conexion", ...nada, error: mensaje };
  }
}

/** Queues every reminder again, for when the destination calendar changes. */
export async function reencolarTodo() {
  const { error } = await crearClienteAdmin().from("recordatorios")
    .update({ sync_estado: "pendiente", sync_intentos: 0, sync_proximo: new Date().toISOString(), google_event_id: null, sync_error: null }).eq("estado", "pendiente");
  if (error) throw new Error(error.message);
}

export interface ConexionGoogle { modo: "servicio" | "oauth" | "ninguno"; conectado: boolean; puedeConectar: boolean; error: string | null; ultimaSync: string | null }

export async function estadoConexion(): Promise<ConexionGoogle> {
  if (!process.env.SUPABASE_SECRET_KEY) return { modo: "ninguno", conectado: false, puedeConectar: false, error: "Falta SUPABASE_SECRET_KEY en el servidor.", ultimaSync: null };
  const { data } = await crearClienteAdmin().from("google_conexion").select("refresh_token_cifrado, ultimo_error, ultima_sync").eq("id", 1).maybeSingle();
  const servicio = cuentaServicioConfigurada();
  return {
    modo: servicio ? "servicio" : oauthConfigurado() ? "oauth" : "ninguno",
    conectado: servicio || (oauthConfigurado() && Boolean(data?.refresh_token_cifrado)),
    puedeConectar: !servicio && oauthConfigurado(),
    error: data?.ultimo_error ?? null, ultimaSync: data?.ultima_sync ?? null,
  };
}

/** After a change: update reminders and send them to Google once the user already has their answer. */
export function programarSync() {
  after(async () => {
    try {
      const { error } = await crearClienteAdmin().rpc("refrescar_recordatorios");
      if (error) throw new Error(error.message);
      await sincronizar(20);
    } catch (e) {
      console.error("[recordatorios]", e); // the daily job will pick it up
    }
  });
}
