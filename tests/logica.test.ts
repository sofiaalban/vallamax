import { describe, expect, it } from "vitest";
import { type Campo, validarCampos } from "@/lib/campos";
import { celda } from "@/lib/csv";
import { cercania, hoy, pesos, sumarDias, sumarMeses } from "@/lib/formato";
import { planFacturas } from "@/lib/plan";

describe("fechas", () => {
  it("uses Pasto's day even when UTC is already tomorrow", () => {
    expect(hoy(new Date("2026-12-17T03:00:00Z"))).toBe("2026-12-16");
  });
  it("adds months like PostgreSQL", () => {
    expect(sumarMeses("2027-01-31", 1)).toBe("2027-02-28");
    expect(sumarMeses("2028-01-31", 1)).toBe("2028-02-29");
    expect(sumarMeses("2026-11-30", 3)).toBe("2027-02-28");
    expect(sumarDias("2027-03-01", -1)).toBe("2027-02-28");
  });
  it("describes closeness", () => {
    expect([0, 1, 5, -3].map((d) => cercania(sumarDias("2027-01-01", d), "2027-01-01"))).toEqual(["hoy", "mañana", "en 5 días", "hace 3 días"]);
  });
});

// Same cases as tests/base-de-datos.test.ts: the preview must match what the database creates.
describe("plan de facturas", () => {
  const v = (meses: number, canon = 1_000_000) => ({ meses, canon_mensual: canon });
  it("3 months, monthly", () => {
    expect(planFacturas("2027-01-15", "mensual", 19, [v(3)], 0)).toEqual([
      { desde: "2027-01-15", hasta: "2027-02-14", total: 1_190_000 },
      { desde: "2027-02-15", hasta: "2027-03-14", total: 1_190_000 },
      { desde: "2027-03-15", hasta: "2027-04-14", total: 1_190_000 }]);
  });
  it("starts on the 31st", () => expect(planFacturas("2027-01-31", "mensual", 0, [v(3)], 0).map((p) => p.hasta)).toEqual(["2027-02-27", "2027-03-30", "2027-04-29"]));
  it("shorter last period", () => expect(planFacturas("2027-01-01", "trimestral", 0, [v(7)], 0).map((p) => p.total)).toEqual([3e6, 3e6, 1e6]));
  it("different terms and one-time services", () => expect(planFacturas("2027-01-01", "mensual", 0, [v(3, 100), v(1, 10)], 32).map((p) => p.total)).toEqual([142, 100, 100]));
  it("single payment", () => expect(planFacturas("2027-01-01", "unico", 0, [v(5, 10)], 0).map((p) => p.total)).toEqual([50]));
});

describe("formularios", () => {
  const campos: Campo[] = [
    { nombre: "nombre", etiqueta: "", tipo: "texto", requerido: true }, { nombre: "correo", etiqueta: "", tipo: "correo" },
    { nombre: "valor", etiqueta: "", tipo: "dinero", requerido: true, min: 1 }, { nombre: "vence", etiqueta: "", tipo: "fecha" },
    { nombre: "valla_id", etiqueta: "", tipo: "seleccion", relacion: "vallas" }, { nombre: "activo", etiqueta: "", tipo: "casilla" }];
  const form = (d: Record<string, string>) => { const f = new FormData(); Object.entries(d).forEach(([k, v]) => f.set(k, v)); return f; };
  it("turns empty optional fields into null", () => {
    expect(validarCampos(campos, form({ nombre: " Ana ", correo: "", valor: "5000", vence: "", valla_id: "" })).datos)
      .toEqual({ nombre: "Ana", correo: "", valor: 5000, vence: null, valla_id: null, activo: false });
  });
  it("reports each bad field in Spanish", () => {
    expect(validarCampos(campos, form({ nombre: " ", correo: "x", valor: "", vence: "2027-02-30", valla_id: "1", activo: "on" })).errores).toEqual({
      nombre: "Este dato es obligatorio.", correo: "Escribe un correo válido.", valor: "Este dato es obligatorio.", vence: "Escribe una fecha válida.", valla_id: "Elige una opción." });
    expect(validarCampos(campos, form({ nombre: "a", valor: "0" })).errores).toEqual({ valor: "El mínimo es 1." });
  });
});

it("writes CSV cells that Excel reads well and never executes", () => {
  expect([1234.5, null, 'a;"b"', "=1+1", "Lona"].map(celda)).toEqual(["1234,5", "", '"a;""b"""', "'=1+1", "Lona"]);
});
it("formats pesos", () => expect(pesos(1190000)).toBe("$ 1.190.000"));
