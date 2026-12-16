// Runs the real migrations on an in-memory PostgreSQL (PGlite) and checks the business rules.
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { beforeAll, describe, expect, it } from "vitest";

const db = new PGlite({ extensions: { btree_gist } });
const ids: Record<string, string> = {};

type Fila = Record<string, unknown>;
async function sql<T = Fila>(q: string, p: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(q, p)).rows;
}
/** Runs a query the way the API does: as a signed-in user, with RLS applied. */
async function como<T = Fila>(quien: string, q: string, p: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [ids[quien]]);
    await tx.exec("set local role authenticated");
    return (await tx.query<T>(q, p)).rows;
  });
}
const uno = async <T = Fila>(p: Promise<T[]>) => (await p)[0];

async function usuario(clave: string, rol?: string) {
  const u = await uno(sql<{ id: string }>(
    "insert into auth.users (email, raw_app_meta_data) values ($1, $2) returning id",
    [`${clave}@prueba.co`, JSON.stringify(rol ? { rol } : {})]));
  ids[clave] = u.id;
}
async function valla(codigo: string, extra = "") {
  const v = await uno(como<{ id: string }>("operador",
    `insert into vallas (codigo, nombre, ancho_m, alto_m, canon_mensual${extra ? ", estado_base" : ""})
     values ($1, $1, 8, 4, 1000000${extra ? `, '${extra}'` : ""}) returning id`, [codigo]));
  return v.id;
}
async function contrato(v: string, inicio: string, meses: number, periodicidad = "mensual", iva = 19) {
  const c = await uno(como<{ id: string }>("operador",
    "select crear_contrato($1, $2::text::date, $3, $4, '', $5) as id",
    [ids.cliente, inicio, periodicidad, iva, JSON.stringify([{ valla_id: v, meses, canon_mensual: 1000000 }])]));
  return c.id;
}
const facturas = (c: string) => sql<{ id: string; ini: string; fin: string; emi: string; ven: string; total: string }>(
  `select id, periodo_inicio::text ini, periodo_fin::text fin, fecha_emision::text emi, fecha_vencimiento::text ven, total
   from facturas where contrato_id = $1 and anulada_en is null order by periodo_num`, [c]);

beforeAll(async () => {
  const leer = (f: string) => readFileSync(new URL(`../supabase/${f}`, import.meta.url), "utf8");
  await db.exec(leer("tests/supabase-stub.sql"));
  for (const f of readdirSync(new URL("../supabase/migrations", import.meta.url)).sort()) await db.exec(leer(`migrations/${f}`));
  await usuario("admin");
  await usuario("operador", "operador");
  await usuario("contabilidad", "contabilidad");
  await usuario("extrano");
  ids.cliente = (await uno(como<{ id: string }>("operador", "insert into clientes (nombre, documento) values ('Cliente Uno', '900') returning id"))).id;
  ids.proveedor = (await uno(como<{ id: string }>("contabilidad", "insert into proveedores (nombre, documento) values ('Lonas SAS', '800') returning id"))).id;
});

describe("roles y RLS", () => {
  it("makes the first user admin and leaves self-registered users inactive", async () => {
    const p = await sql("select email, rol, activo from perfiles order by created_at");
    expect(p).toEqual([
      { email: "admin@prueba.co", rol: "admin", activo: true },
      { email: "operador@prueba.co", rol: "operador", activo: true },
      { email: "contabilidad@prueba.co", rol: "contabilidad", activo: true },
      { email: "extrano@prueba.co", rol: "operador", activo: false },
    ]);
  });
  it("shows nothing to an inactive user and rejects their writes", async () => {
    expect(await como("extrano", "select * from clientes")).toEqual([]);
    expect(await como("extrano", "select * from v_facturas")).toEqual([]);
    await expect(como("extrano", "insert into clientes (nombre, documento) values ('x', 'x')")).rejects.toThrow(/row-level security/);
    await expect(como("extrano", "select refrescar_recordatorios()")).rejects.toThrow(/rol/);
  });
  it("blocks role escalation, hidden tables and direct writes to calculated columns", async () => {
    expect(await como("operador", "update perfiles set rol = 'admin' where id = $1 returning id", [ids.operador])).toEqual([]);
    await expect(como("admin", "select * from google_conexion")).rejects.toThrow(/permission denied/);
    await expect(como("contabilidad", "update facturas set pagado = 1")).rejects.toThrow(/permission denied/);
    await expect(como("contabilidad", "update cuentas_por_pagar set pagado = 1")).rejects.toThrow(/permission denied/);
    await expect(como("admin", "update recordatorios set sync_estado = 'error'")).rejects.toThrow(/permission denied/);
  });
  it("hides supplier bank accounts from the operator", async () => {
    await como("contabilidad", "insert into proveedor_cuentas (proveedor_id, banco, tipo_cuenta, numero) values ($1, 'Banco', 'ahorros', '1')", [ids.proveedor]);
    expect(await como("operador", "select * from proveedor_cuentas")).toEqual([]);
    expect(await como("contabilidad", "select * from proveedor_cuentas")).toHaveLength(1);
  });
  it("lets only the admin delete", async () => {
    expect(await como("operador", "delete from clientes returning id")).toEqual([]);
  });
  it("never leaves the company without an active admin", async () => {
    await expect(como("admin", "update perfiles set activo = false where id = $1", [ids.admin])).rejects.toThrow(/administrador/);
  });
});

describe("contratos y facturas por periodo", () => {
  it("creates 3 advance invoices for a 3-month monthly rental", async () => {
    const c = await contrato(await valla("A1"), "2027-01-15", 3);
    const f = await facturas(c);
    expect(f.map((x) => [x.ini, x.fin, x.emi, x.ven])).toEqual([
      ["2027-01-15", "2027-02-14", "2027-01-15", "2027-01-15"],
      ["2027-02-15", "2027-03-14", "2027-02-15", "2027-02-15"],
      ["2027-03-15", "2027-04-14", "2027-03-15", "2027-03-15"],
    ]);
    expect(f.map((x) => Number(x.total))).toEqual([1190000, 1190000, 1190000]);
    const k = await uno(sql("select fecha_fin::text f, valor_total from contratos where id = $1", [c]));
    expect(k.f).toBe("2027-04-14");
    expect(Number(k.valor_total)).toBe(3570000);
  });
  it("does not drift when the contract starts on the 31st", async () => {
    const f = await facturas(await contrato(await valla("A2"), "2027-01-31", 3));
    expect(f.map((x) => x.ini)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
    expect(f.map((x) => x.fin)).toEqual(["2027-02-27", "2027-03-30", "2027-04-29"]);
  });
  it("bills only the remaining months in the last period", async () => {
    const f = await facturas(await contrato(await valla("A3"), "2027-01-01", 7, "trimestral", 0));
    expect(f.map((x) => Number(x.total))).toEqual([3000000, 3000000, 1000000]);
  });
  it("bills each billboard only for its own months and services once", async () => {
    const [a, b] = [await valla("A4"), await valla("A5")];
    const c = await uno(como<{ id: string }>("admin", "select crear_contrato($1, '2027-01-01', 'mensual', 0, '', $2, $3) as id", [ids.cliente,
      JSON.stringify([{ valla_id: a, meses: 3, canon_mensual: 100 }, { valla_id: b, meses: 1, canon_mensual: 10 }]),
      JSON.stringify([{ descripcion: "Lona", cantidad: 32, valor_unitario: 1 }])]));
    expect((await facturas(c.id)).map((x) => Number(x.total))).toEqual([142, 100, 100]);
  });
  it("refuses overlapping rentals but accepts back-to-back ones", async () => {
    const v = await valla("A6");
    await contrato(v, "2027-01-01", 2);
    await expect(contrato(v, "2027-02-28", 1)).rejects.toThrow(/alquileres_sin_cruce/);
    await contrato(v, "2027-03-01", 1);
    // The failed attempt must not leave half a contract behind.
    expect(await sql("select id from alquileres where valla_id = $1", [v])).toHaveLength(2);
  });
  it("refuses inactive billboards and roles without permission", async () => {
    await expect(contrato(await valla("A7", "inactiva"), "2027-01-01", 1)).rejects.toThrow(/inactiva/);
    await expect(como("contabilidad", "select crear_contrato($1, '2027-01-01', 'mensual', 0, '', '[]')", [ids.cliente])).rejects.toThrow(/rol/);
  });
  it("frees the billboard and voids unissued invoices when cancelled", async () => {
    const v = await valla("A8");
    const c = await contrato(v, "2027-01-01", 6);
    const [f1] = await facturas(c);
    await como("contabilidad", "select emitir_factura($1, 'SETP-1', '2027-01-01')", [f1.id]);
    await como("admin", "select cancelar_contrato($1, '2027-02-10', 'Incumplimiento')", [c]);
    expect((await facturas(c)).map((x) => x.id)).toEqual([f1.id]);
    await contrato(v, "2027-02-11", 1);
  });
});

describe("estado de las vallas", () => {
  const estado = async (id: string) => (await uno(sql<{ estado: string }>("select estado from v_vallas where id = $1", [id]))).estado;
  it("derives the state from the rentals and keeps manual changes in the history", async () => {
    const [hoy] = await sql<{ d: string; f: string }>("select private.hoy()::text d, (private.hoy() + 40)::text f");
    const v = await valla("B1");
    expect(await estado(v)).toBe("disponible");
    await contrato(v, hoy.f, 1);
    expect(await estado(v)).toBe("reservada");
    const w = await valla("B2");
    await contrato(w, hoy.d, 1);
    expect(await estado(w)).toBe("alquilada");
    await como("operador", "update vallas set estado_base = 'mantenimiento' where id = $1", [w]);
    expect(await estado(w)).toBe("mantenimiento");
    expect(await sql("select nuevo from valla_historial where valla_id = $1 order by created_at", [w])).toEqual([{ nuevo: "disponible" }, { nuevo: "mantenimiento" }]);
  });
});

describe("cotizaciones", () => {
  const cotizar = (items: object[], hasta = "2099-01-01") => uno(como<{ id: string }>("operador",
    "select guardar_cotizacion(null, $1, 'completo', '2026-01-01', $2::text::date, 19, '', $3) as id", [ids.cliente, hasta, JSON.stringify(items)]));
  const pasar = (id: string, e: string) => como("operador", "select cambiar_estado_cotizacion($1, $2)", [id, e]);
  const lona = { tipo: "impresion_lona", valla_id: "", descripcion: "Lona 8 x 4", cantidad: 32, meses: 1, valor_unitario: 25000 };

  it("totals the quote and turns it into a contract once", async () => {
    const v = await valla("C1");
    const { id } = await cotizar([{ tipo: "valla", valla_id: v, descripcion: "Valla C1", cantidad: 1, meses: 3, valor_unitario: 1000000 }, lona]);
    const q = await uno(sql("select subtotal, iva, total from cotizaciones where id = $1", [id]));
    expect([q.subtotal, q.iva, q.total].map(Number)).toEqual([3800000, 722000, 4522000]);
    await expect(como("operador", "select convertir_en_contrato($1, '2027-01-01', 'mensual')", [id])).rejects.toThrow(/aprobadas/);
    await pasar(id, "enviada"); await pasar(id, "aprobada");
    await expect(como("operador", "select convertir_en_factura($1)", [id])).rejects.toThrow(/contrato/);
    const c = await uno(como<{ id: string }>("operador", "select convertir_en_contrato($1, '2027-01-01', 'mensual') as id", [id]));
    const f = await facturas(c.id);
    expect(f.map((x) => Number(x.total))).toEqual([2142000, 1190000, 1190000]); // print goes on the first invoice
    expect(f.reduce((s, x) => s + Number(x.total), 0)).toBe(4522000);           // and the contract adds up to the quote
    await expect(como("operador", "select convertir_en_contrato($1, '2028-01-01', 'mensual')", [id])).rejects.toThrow(/ya tiene contrato/);
    await expect(pasar(id, "borrador")).rejects.toThrow(/convirtió/);
  });
  it("turns a print-only quote into an invoice", async () => {
    const { id } = await cotizar([lona]);
    await pasar(id, "enviada"); await pasar(id, "aprobada");
    await como("operador", "select convertir_en_factura($1)", [id]);
    await expect(como("operador", "select convertir_en_factura($1)", [id])).rejects.toThrow(/ya tiene factura/);
  });
  it("shows expired quotes as vencida and does not approve them", async () => {
    const { id } = await cotizar([lona], "2026-01-02");
    expect((await uno(sql("select estado from v_cotizaciones where id = $1", [id]))).estado).toBe("vencida");
    await expect(pasar(id, "enviada")).rejects.toThrow(/vencida/);
  });
});

describe("pagos", () => {
  it("moves the invoice through its states and refuses to overpay", async () => {
    const [f] = await facturas(await contrato(await valla("D1"), "2027-05-01", 1));
    const pagar = (v: number) => como<{ id: string }>("contabilidad", "insert into pagos_clientes (factura_id, valor) values ($1, $2) returning id", [f.id, v]);
    const ver = async () => { const r = await uno(sql("select estado, saldo from v_facturas where id = $1", [f.id])); return [r.estado, Number(r.saldo)]; };
    expect(await ver()).toEqual(["programada", 1190000]);
    await expect(pagar(1)).rejects.toThrow(/emitidas/);
    await como("contabilidad", "select emitir_factura($1, '', '2027-05-01')", [f.id]);
    expect(await ver()).toEqual(["pendiente", 1190000]);
    await pagar(190000);
    expect(await ver()).toEqual(["parcial", 1000000]);
    await expect(pagar(1000001)).rejects.toThrow(/facturas_pago_maximo/);
    const [p] = await pagar(1000000);
    expect(await ver()).toEqual(["pagada", 0]);
    await expect(como("admin", "select anular_factura($1, '', false)", [f.id])).rejects.toThrow(/abonos/);
    await como("admin", "delete from pagos_clientes where id = $1", [p.id]);
    expect(await ver()).toEqual(["parcial", 1000000]);
    await expect(como("operador", "insert into pagos_clientes (factura_id, valor) values ($1, 1)", [f.id])).rejects.toThrow(/row-level security/);
  });
  it("can void an invoice and leave a corrected copy scheduled", async () => {
    const c = await contrato(await valla("D2"), "2027-05-01", 1);
    const [f] = await facturas(c);
    await como("contabilidad", "select emitir_factura($1, 'X-1', '2027-05-01')", [f.id]);
    await como("contabilidad", "select anular_factura($1, 'Error', true)", [f.id]);
    const [g] = await facturas(c);
    expect(g.id).not.toBe(f.id);
    expect(g.total).toBe(f.total);
  });
});

describe("impuestos y recordatorios", () => {
  const rec = (o: string) => sql<Fila>("select tipo, estado, fecha_objetivo::text objetivo, fecha_aviso::text aviso, sync_estado from recordatorios where origen = $1 order by tipo", [o]);
  const refrescar = () => como("operador", "select refrescar_recordatorios()");

  it("calculates a settlement and follows it from request to certificate", async () => {
    const t = await uno(sql<{ id: string }>("select id from tipos_impuesto where modo = 'por_mil'"));
    const l = await uno(como<{ id: string; valor: string }>("contabilidad",
      `insert into liquidaciones (tipo_id, periodo, modo, base, tarifa, ajuste, fecha_limite)
       values ($1, '2026', 'por_mil', 50000000, 7, 1000, '2027-03-10') returning id, valor`, [t.id]));
    expect(Number(l.valor)).toBe(351000);
    await refrescar();
    expect(await rec(`liquidaciones:${l.id}`)).toMatchObject([{ tipo: "solicitud_liquidacion", estado: "pendiente", aviso: "2027-03-09" }]);
    await como("contabilidad", "update liquidaciones set estado = 'pendiente_pago' where id = $1", [l.id]);
    await refrescar();
    expect(await rec(`liquidaciones:${l.id}`)).toMatchObject([{ tipo: "impuesto_municipal", estado: "pendiente" }, { tipo: "solicitud_liquidacion", estado: "resuelto" }]);
    await como("contabilidad", "update liquidaciones set estado = 'pagada', fecha_pago = '2027-03-01', certificado = 'por_solicitar', certificado_fecha = '2027-03-20' where id = $1", [l.id]);
    await refrescar();
    expect(await rec(`certificado:${l.id}`)).toMatchObject([{ tipo: "certificado_pago", estado: "pendiente", aviso: "2027-03-19" }]);
  });
  it("creates the four vehicle reminders, T-1, without duplicates", async () => {
    const v = await uno(como<{ id: string }>("operador",
      "insert into vehiculos (placa, soat_vence, seguro_vence, tecnomecanica_vence, impuesto_vence) values ('ABC123', '2027-03-01', '2027-04-01', '2027-05-01', '2027-06-01') returning id"));
    await refrescar(); await refrescar();
    const r = await rec(`vehiculos:${v.id}`);
    expect(r.map((x) => x.tipo).sort()).toEqual(["impuesto_municipal", "seguro_vehicular", "soat", "tecnomecanica"]);
    expect(r.find((x) => x.tipo === "soat")).toMatchObject({ objetivo: "2027-03-01", aviso: "2027-02-28" });

    // Synced, then the SOAT is renewed: the event must be queued again with the new date.
    await sql("update recordatorios set sync_estado = 'sincronizado' where origen = $1", [`vehiculos:${v.id}`]);
    await refrescar();
    expect((await rec(`vehiculos:${v.id}`)).every((x) => x.sync_estado === "sincronizado")).toBe(true);
    await como("operador", "update vehiculos set soat_vence = '2028-03-01' where id = $1", [v.id]);
    await refrescar();
    expect((await rec(`vehiculos:${v.id}`)).find((x) => x.tipo === "soat")).toMatchObject({ aviso: "2028-02-29", estado: "pendiente", sync_estado: "pendiente" });
  });
  it("closes the reminder when the supplier is paid and reopens it if the payment is deleted", async () => {
    const c = await uno(como<{ id: string }>("contabilidad", "insert into cuentas_por_pagar (proveedor_id, concepto, fecha, fecha_vencimiento, total) values ($1, 'Lona', '2027-01-01', '2027-01-30', 500) returning id", [ids.proveedor]));
    await refrescar();
    const p = await uno(como<{ id: string }>("contabilidad", "insert into pagos_proveedores (cuenta_id, valor) values ($1, 500) returning id", [c.id]));
    await refrescar();
    expect(await rec(`cuentas_por_pagar:${c.id}`)).toMatchObject([{ estado: "resuelto" }]);
    await como("admin", "delete from pagos_proveedores where id = $1", [p.id]);
    await refrescar();
    expect(await rec(`cuentas_por_pagar:${c.id}`)).toMatchObject([{ estado: "pendiente" }]);
  });
  it("keeps 'hecho' when a person closed the reminder", async () => {
    await sql("update recordatorios set estado = 'hecho' where tipo = 'control_pagos'");
    await refrescar();
    expect(await sql("select estado from recordatorios where tipo = 'control_pagos'")).toEqual([{ estado: "hecho" }]);
  });
});

describe("tablero e informes", () => {
  it("runs every aggregate for a normal user", async () => {
    const t = await uno(como<{ t: Record<string, number> }>("operador", "select tablero() t"));
    expect(Object.keys(t.t)).toContain("por_cobrar");
    expect(await como("operador", "select * from serie_mensual(6)")).toHaveLength(6);
    await como("operador", "select resumen_periodo('2027-01-01', '2027-12-31')");
    const r = await como("operador", "select codigo, dias_alquilada, ocupacion_pct from rendimiento_vallas('2027-01-01', '2027-01-31') where codigo = 'A1'");
    expect(r).toMatchObject([{ dias_alquilada: 17 }]);
  });
});
