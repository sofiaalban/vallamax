// Checks the sync against a fake Google that behaves like the documented API.
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { construirEvento, ErrorGoogle, tokenCuentaServicio, tokenDesdeRefresh } from "@/lib/google/calendario";
import { cifrar, descifrar } from "@/lib/google/cifrado";
import { type Almacen, procesar, proximoIntento } from "@/lib/google/sincronizar";
import type { Recordatorio } from "@/lib/tipos";

const HOY = "2027-03-01";
const rec = (c: Partial<Recordatorio> = {}): Recordatorio => ({
  id: "11111111-2222-4333-8444-555555555555", tipo: "soat", titulo: "Renovar SOAT de ABC123", notas: "", fecha_objetivo: "2027-03-10", fecha_aviso: "2027-03-09",
  origen: null, enlace: "/vehiculos/1", estado: "pendiente", sync_estado: "pendiente", sync_intentos: 0, sync_error: null, google_event_id: null, updated_at: "", ...c });
const ID = "11111111222243338444555555555555";

let eventos: Map<string, Record<string, unknown>>;
let fallas: number[]; // statuses to return before behaving normally
let llamadas: string[];
const guardados: Record<string, unknown>[] = [];
const almacen = (...r: Recordatorio[]): Almacen => ({ pendientes: async () => r, guardar: async (_r, c) => { guardados.push(c); } });

beforeEach(() => {
  vi.stubEnv("APP_URL", "https://vallamax.test");
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 500 });
  eventos = new Map(); fallas = []; llamadas = []; guardados.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const r = (status: number, cuerpo: object = {}) => new Response(status === 204 ? null : JSON.stringify(cuerpo), { status });
    llamadas.push(String(init.method));
    const falla = fallas.shift();
    if (falla) return r(falla, { error: { message: "falla simulada" } });
    const id = url.split("/events/")[1];
    if (init.method === "POST") {
      const e = JSON.parse(String(init.body));
      if (eventos.has(e.id)) return r(409, {});
      eventos.set(e.id, e); return r(200, e);
    }
    if (init.method === "PUT") { eventos.set(id, JSON.parse(String(init.body))); return r(200); }
    return eventos.delete(id) ? r(204) : r(410);
  }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("evento", () => {
  it("is placed at 8:00 one day before, Pasto time", () => {
    expect(construirEvento(rec(), HOY)).toMatchObject({ summary: "Mañana: Renovar SOAT de ABC123", start: { dateTime: "2027-03-09T08:00:00", timeZone: "America/Bogota" } });
  });
  it("goes today when the due date is today", () => {
    expect(construirEvento(rec({ fecha_objetivo: HOY, fecha_aviso: "2027-02-28" }), HOY)).toMatchObject({ summary: "Hoy: Renovar SOAT de ABC123", start: { dateTime: "2027-03-01T08:00:00" } });
  });
});

describe("sincronización", () => {
  it("creates once and then updates: repeating never duplicates", async () => {
    await procesar(almacen(rec()), "t", 10, HOY);
    await procesar(almacen(rec({ titulo: "Otro" })), "t", 10, HOY);
    expect([...eventos.keys()]).toEqual([ID]);
    expect(eventos.get(ID)).toMatchObject({ summary: "Mañana: Otro" });
    expect(guardados.at(-1)).toMatchObject({ google_event_id: ID, sync_estado: "sincronizado" });
  });
  it("deletes the event when the reminder is solved, even if it was already gone", async () => {
    await procesar(almacen(rec()), "t", 10, HOY);
    await procesar(almacen(rec({ estado: "resuelto", google_event_id: ID })), "t", 10, HOY);
    expect(eventos.size).toBe(0);
    expect(await procesar(almacen(rec({ estado: "hecho", google_event_id: ID })), "t", 10, HOY)).toEqual({ sincronizados: 1, fallidos: 0 });
  });
  it("does not announce overdue reminders", async () => {
    await procesar(almacen(rec({ fecha_objetivo: "2027-02-01", fecha_aviso: "2027-01-31" })), "t", 10, HOY);
    expect(llamadas).toEqual([]);
  });
  it("retries temporary failures on the spot", async () => {
    fallas = [503, 429];
    expect(await procesar(almacen(rec()), "t", 10, HOY)).toEqual({ sincronizados: 1, fallidos: 0 });
    expect(llamadas).toHaveLength(3);
  });
  it("schedules a later attempt when Google keeps failing, and continues with the rest", async () => {
    fallas = [500, 500, 500];
    const otro = rec({ id: "99999999-2222-4333-8444-555555555555" });
    expect(await procesar(almacen(rec(), otro), "t", 10, HOY)).toEqual({ sincronizados: 1, fallidos: 1 });
    expect(guardados[0]).toMatchObject({ sync_estado: "error", sync_intentos: 1 });
  });
  it("stops at once, without using up attempts, when access is denied", async () => {
    fallas = [401];
    await expect(procesar(almacen(rec(), rec()), "t", 10, HOY)).rejects.toBeInstanceOf(ErrorGoogle);
    expect(llamadas).toHaveLength(1);
    expect(guardados).toEqual([]);
  });
  it("waits longer after each failure", () => {
    expect([1, 2, 3, 20].map((n) => (Date.parse(proximoIntento(n, 0)) / 60_000))).toEqual([5, 10, 20, 1440]);
  });
});

describe("credenciales", () => {
  it("encrypts the token and detects tampering", () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
    const c = cifrar("1//secreto");
    expect(c).not.toContain("secreto");
    expect(descifrar(c)).toBe("1//secreto");
    const b = Buffer.from(c, "base64"); b[b.length - 1] ^= 1;
    expect(() => descifrar(b.toString("base64"))).toThrow();
  });
  it("explains a revoked permission", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }));
    await expect(tokenDesdeRefresh("x")).rejects.toMatchObject({ alcance: "conexion", codigo: "invalid_grant" });
  });
  it("signs the service account request with a key stored on one line", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "a@b.iam.gserviceaccount.com");
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_KEY", privateKey.replaceAll("\n", "\\n"));
    let cuerpo = "";
    vi.stubGlobal("fetch", async (_u: string, i: RequestInit) => { cuerpo = String(i.body); return new Response(JSON.stringify({ access_token: "ok" })); });
    expect(await tokenCuentaServicio()).toBe("ok");
    expect(new URLSearchParams(cuerpo).get("assertion")!.split(".")).toHaveLength(3);
  });
});
