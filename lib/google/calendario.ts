import "server-only";
import { createSign } from "node:crypto";
import { sumarDias } from "@/lib/formato";
import type { Recordatorio } from "@/lib/tipos";

// Direct REST calls: we need four endpoints, so the googleapis package (very large) is not worth it.
export const ALCANCE = "https://www.googleapis.com/auth/calendar.events";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/calendar/v3";

/**
 * "conexion": the account or the calendar is the problem, so every event would fail the same way.
 * "evento": only this reminder failed; it is retried later.
 */
export class ErrorGoogle extends Error {
  constructor(message: string, readonly alcance: "conexion" | "evento", readonly codigo = "") { super(message); }
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Retries what is usually temporary: rate limits, Google 5xx and network failures. */
async function pedir(url: string, init: RequestInit): Promise<{ status: number; cuerpo: Record<string, unknown> }> {
  for (let intento = 0; ; intento++) {
    let status = 0;
    let cuerpo: Record<string, unknown> = {};
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000), cache: "no-store" });
      status = r.status;
      cuerpo = await r.json().catch(() => ({}));
    } catch { /* network failure or timeout: status stays 0 */ }
    const temporal = status === 0 || status === 429 || status >= 500 || (status === 403 && /rateLimitExceeded/i.test(JSON.stringify(cuerpo)));
    if (!temporal) return { status, cuerpo };
    if (intento === 2) throw new ErrorGoogle(status ? `Google respondió ${status}` : "Google no respondió", "evento");
    await esperar(400 * 2 ** intento);
  }
}

async function pedirToken(datos: Record<string, string>) {
  const { status, cuerpo } = await pedir(TOKEN_URL, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(datos),
  });
  if (status !== 200 || typeof cuerpo.access_token !== "string") {
    const codigo = String(cuerpo.error ?? status);
    throw new ErrorGoogle(codigo === "invalid_grant" ? "Google ya no acepta el permiso. Vuelve a conectar la cuenta." : `Google rechazó la autenticación (${codigo}).`, "conexion", codigo);
  }
  return cuerpo as { access_token: string; refresh_token?: string; scope?: string };
}

// ── Option A: OAuth 2.0 with the company's Google account ──
export const urlCallback = () => `${process.env.APP_URL}/api/google/callback`;
export const oauthConfigurado = () =>
  Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.APP_URL && process.env.TOKEN_ENCRYPTION_KEY);

export function urlAutorizacion(estado: string) {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: urlCallback(), response_type: "code", scope: ALCANCE, state: estado,
    access_type: "offline", prompt: "consent", // both are needed for Google to return a refresh token
  })}`;
}
const credenciales = () => ({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET! });
export const canjearCodigo = (code: string) => pedirToken({ ...credenciales(), code, redirect_uri: urlCallback(), grant_type: "authorization_code" });
export const tokenDesdeRefresh = async (refresh: string) =>
  (await pedirToken({ ...credenciales(), refresh_token: refresh, grant_type: "refresh_token" })).access_token;

// ── Option B: service account with a shared calendar, set only with environment variables ──
export const cuentaServicioConfigurada = () =>
  Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_SERVICE_ACCOUNT_KEY && process.env.GOOGLE_CALENDAR_ID);

export async function tokenCuentaServicio() {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const ahora = Math.floor(Date.now() / 1000);
  const cuerpo = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL, scope: ALCANCE, aud: TOKEN_URL, iat: ahora, exp: ahora + 3600 })}`;
  // Hosting panels store the key on one line with literal "\n".
  const firma = createSign("RSA-SHA256").update(cuerpo).sign(process.env.GOOGLE_SERVICE_ACCOUNT_KEY!.replace(/\\n/g, "\n"), "base64url");
  return (await pedirToken({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${cuerpo}.${firma}` })).access_token;
}

// ── Events ──
export const calendarioId = () => process.env.GOOGLE_CALENDAR_ID || "primary";

/** The event id is the reminder's own id. Google rejects duplicates, so a retry can never create two events. */
export const idEvento = (r: Pick<Recordatorio, "id">) => r.id.replaceAll("-", "");

export function construirEvento(r: Pick<Recordatorio, "titulo" | "notas" | "fecha_objetivo" | "fecha_aviso" | "enlace">, hoy: string) {
  // T-1. If the reminder was created on the due date itself, the event goes today.
  const dia = r.fecha_aviso < hoy ? hoy : r.fecha_aviso;
  const cuando = dia === r.fecha_objetivo ? "Hoy" : dia === sumarDias(r.fecha_objetivo, -1) ? "Mañana" : r.fecha_objetivo;
  const enlace = r.enlace && process.env.APP_URL ? `${process.env.APP_URL}${r.enlace}` : "";
  return {
    status: "confirmed", // also revives an event that had been deleted
    summary: `${cuando}: ${r.titulo}`,
    description: [r.notas, `Fecha límite: ${r.fecha_objetivo}`, enlace].filter(Boolean).join("\n"),
    start: { dateTime: `${dia}T08:00:00`, timeZone: "America/Bogota" },
    end: { dateTime: `${dia}T08:30:00`, timeZone: "America/Bogota" },
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 0 }] },
  };
}

function revisar({ status, cuerpo }: Awaited<ReturnType<typeof pedir>>) {
  if (status < 300) return;
  const detalle = (cuerpo.error as { message?: string } | undefined)?.message ?? `código ${status}`;
  if (status === 401 || status === 403) throw new ErrorGoogle(`Google negó el acceso al calendario: ${detalle}`, "conexion");
  if (status === 404) throw new ErrorGoogle("No se encontró el calendario. Revisa GOOGLE_CALENDAR_ID y que esté compartido.", "conexion");
  throw new ErrorGoogle(`Google rechazó el evento: ${detalle}`, "evento");
}

const llamar = (token: string, metodo: string, ruta: string, cuerpo?: object) =>
  pedir(`${API}/calendars/${encodeURIComponent(calendarioId())}/events${ruta}`, {
    method: metodo, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: cuerpo && JSON.stringify(cuerpo),
  });

/** Creates the event, or updates it if it already exists. */
export async function guardarEvento(token: string, r: Recordatorio, hoy: string) {
  const id = idEvento(r);
  const evento = construirEvento(r, hoy);
  let respuesta = await llamar(token, "POST", "", { id, ...evento });
  if (respuesta.status === 409) respuesta = await llamar(token, "PUT", `/${id}`, evento);
  revisar(respuesta);
  return id;
}

export async function borrarEvento(token: string, id: string) {
  const respuesta = await llamar(token, "DELETE", `/${id}`);
  if (respuesta.status !== 404 && respuesta.status !== 410) revisar(respuesta); // already gone is fine
}
