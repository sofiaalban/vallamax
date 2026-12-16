import "server-only";
import { z } from "zod";
import { filas, todas } from "./datos";
import { ESTADOS, METODOS } from "./etiquetas";
import { hoy } from "./formato";
import { crearCliente } from "./supabase/servidor";
import type { CarteraCliente, Contrato, CuentaPorPagar, Factura, Liquidacion } from "./tipos";

export type Formato = "texto" | "dinero" | "fecha" | "numero" | "porcentaje";
export interface Columna { clave: string; titulo: string; formato?: Formato; sumar?: boolean }
export type Fila = Record<string, string | number | null>;
export interface Informe { titulo: string; columnas: Columna[]; filas: Fila[] }

type Filtro = "fechas" | "cliente" | "proveedor" | "estado";
export const INFORMES = {
  evaluacion: { titulo: "Evaluación general", detalle: "Ventas, recaudo, gastos y ocupación del periodo", filtros: ["fechas"], estados: [] },
  cartera: { titulo: "Cartera por cliente", detalle: "Saldos a hoy por edad de la deuda", filtros: ["cliente"], estados: [] },
  facturas: { titulo: "Facturas", detalle: "Por fecha de emisión", filtros: ["fechas", "cliente", "estado"], estados: ["programada", "pendiente", "parcial", "vencida", "pagada", "anulada"] },
  recaudo: { titulo: "Abonos recibidos", detalle: "Por fecha de pago", filtros: ["fechas", "cliente"], estados: [] },
  obligaciones: { titulo: "Cuentas por pagar", detalle: "Por fecha de vencimiento", filtros: ["fechas", "proveedor", "estado"], estados: ["pendiente", "parcial", "vencida", "pagada"] },
  pagos: { titulo: "Pagos a proveedores", detalle: "Por fecha de pago", filtros: ["fechas", "proveedor"], estados: [] },
  vallas: { titulo: "Rendimiento por valla", detalle: "Ocupación e ingresos sin IVA", filtros: ["fechas"], estados: [] },
  contratos: { titulo: "Contratos", detalle: "Contratos activos en el periodo", filtros: ["fechas", "cliente", "estado"], estados: ["programado", "vigente", "por_vencer", "finalizado", "cancelado"] },
  impuestos: { titulo: "Impuestos", detalle: "Por fecha límite", filtros: ["fechas", "estado"], estados: ["calculada", "pendiente_pago", "pagada"] },
} satisfies Record<string, { titulo: string; detalle: string; filtros: Filtro[]; estados: string[] }>;
export type ClaveInforme = keyof typeof INFORMES;
export const usaFiltro = (c: ClaveInforme, f: Filtro) => (INFORMES[c].filtros as Filtro[]).includes(f);

export interface Filtros { tipo: ClaveInforme; desde: string; hasta: string; cliente: string; proveedor: string; estado: string }

/** Reads the filters from the URL; anything invalid falls back to its default. */
export function leerFiltros(p: Record<string, string | string[] | undefined>): Filtros {
  const dia = hoy();
  const tipo = z.enum(Object.keys(INFORMES) as [ClaveInforme]).catch("evaluacion").parse(p.tipo);
  const desde = z.iso.date().catch(`${dia.slice(0, 4)}-01-01`).parse(p.desde);
  const hasta = z.iso.date().catch(`${dia.slice(0, 4)}-12-31`).parse(p.hasta);
  const id = z.uuid().catch("");
  const estado = (INFORMES[tipo].estados as string[]).includes(String(p.estado)) ? String(p.estado) : "";
  return { tipo, desde: desde <= hasta ? desde : hasta, hasta: desde <= hasta ? hasta : desde, cliente: id.parse(p.cliente), proveedor: id.parse(p.proveedor), estado };
}

const nombreEstado = (e: string) => ESTADOS[e]?.[0] ?? e;
const C = (clave: string, titulo: string, formato?: Formato, sumar = false): Columna => ({ clave, titulo, formato, sumar });

export async function generarInforme(f: Filtros): Promise<Informe> {
  const db = await crearCliente();
  const { titulo } = INFORMES[f.tipo];

  switch (f.tipo) {
    case "evaluacion": {
      const [{ data: r, error }, vallas] = await Promise.all([
        db.rpc("resumen_periodo", { p_desde: f.desde, p_hasta: f.hasta }),
        filas<{ ocupacion_pct: number }>(db.rpc("rendimiento_vallas", { p_desde: f.desde, p_hasta: f.hasta })),
      ]);
      if (error) throw new Error(error.message);
      const s = r as Record<string, number>;
      const ocupacion = vallas.length ? Math.round((vallas.reduce((t, v) => t + v.ocupacion_pct, 0) / vallas.length) * 10) / 10 : 0;
      const filasE: [string, number, string][] = [
        ["Facturado a clientes, con IVA", s.facturado, "dinero"], ["IVA incluido en lo facturado", s.iva_facturado, "dinero"],
        ["Recaudado de clientes", s.recaudado, "dinero"], ["Obligaciones con proveedores registradas", s.gastos, "dinero"],
        ["Pagado a proveedores", s.pagado_proveedores, "dinero"], ["Impuestos pagados", s.impuestos_pagados, "dinero"],
        ["Flujo de caja: recaudado menos pagado", s.recaudado - s.pagado_proveedores - s.impuestos_pagados, "dinero"],
        ["Ocupación promedio de vallas", ocupacion, "porcentaje"], ["Cotizaciones hechas", s.cotizaciones, "numero"],
        ["Cotizaciones aprobadas", s.cotizaciones_aprobadas, "numero"], ["Contratos iniciados", s.contratos, "numero"],
      ];
      return { titulo, columnas: [C("concepto", "Concepto"), C("valor", "Resultado", "numero")], filas: filasE.map(([concepto, valor, formato]) => ({ concepto, valor, formato })) };
    }
    case "cartera": {
      const d = await todas<CarteraCliente>(() => { const q = db.from("v_cartera_clientes").select("*"); return (f.cliente ? q.eq("cliente_id", f.cliente) : q).order("saldo", { ascending: false }).order("cliente_id"); });
      return { titulo, filas: d as unknown as Fila[], columnas: [C("cliente", "Cliente"), C("documento", "NIT"), C("facturas", "Facturas", "numero", true), C("al_dia", "Al día", "dinero", true), C("mora_30", "1 a 30 días", "dinero", true), C("mora_60", "31 a 60 días", "dinero", true), C("mora_mas", "Más de 60", "dinero", true), C("saldo", "Saldo", "dinero", true), C("dias_mora", "Mora máxima (días)", "numero")] };
    }
    case "facturas": {
      const d = await todas<Factura>(() => {
        let q = db.from("v_facturas").select("*").gte("fecha_emision", f.desde).lte("fecha_emision", f.hasta);
        if (f.cliente) q = q.eq("cliente_id", f.cliente);
        q = f.estado ? q.eq("estado", f.estado) : q.neq("estado", "anulada"); // voided invoices would inflate the totals
        return q.order("fecha_emision").order("id");
      });
      return { titulo, filas: d.map((x) => ({ numero: x.numero ?? "Sin emitir", cliente: x.cliente, contrato: x.contrato, fecha_emision: x.fecha_emision, fecha_vencimiento: x.fecha_vencimiento, estado: nombreEstado(x.estado), dias_mora: x.dias_mora, total: x.total, pagado: x.pagado, saldo: x.saldo })),
        columnas: [C("numero", "Factura"), C("cliente", "Cliente"), C("contrato", "Contrato"), C("fecha_emision", "Emisión", "fecha"), C("fecha_vencimiento", "Vence", "fecha"), C("estado", "Estado"), C("dias_mora", "Mora (días)", "numero"), C("total", "Total", "dinero", true), C("pagado", "Abonado", "dinero", true), C("saldo", "Saldo", "dinero", true)] };
    }
    case "recaudo": {
      const d = await todas<Fila>(() => { const q = db.from("v_pagos_clientes").select("*").gte("fecha", f.desde).lte("fecha", f.hasta); return (f.cliente ? q.eq("cliente_id", f.cliente) : q).order("fecha").order("id"); });
      return { titulo, filas: d.map((x) => ({ ...x, metodo: METODOS[String(x.metodo)] })), columnas: [C("fecha", "Fecha", "fecha"), C("cliente", "Cliente"), C("factura", "Factura"), C("metodo", "Método"), C("referencia", "Referencia"), C("valor", "Valor", "dinero", true)] };
    }
    case "obligaciones": {
      const d = await todas<CuentaPorPagar>(() => {
        let q = db.from("v_cuentas_por_pagar").select("*").gte("fecha_vencimiento", f.desde).lte("fecha_vencimiento", f.hasta);
        if (f.proveedor) q = q.eq("proveedor_id", f.proveedor);
        if (f.estado) q = q.eq("estado", f.estado);
        return q.order("fecha_vencimiento").order("id");
      });
      return { titulo, filas: d.map((x) => ({ proveedor: x.proveedor, numero_factura: x.numero_factura, concepto: x.concepto, fecha_vencimiento: x.fecha_vencimiento, estado: nombreEstado(x.estado), total: x.total, pagado: x.pagado, saldo: x.saldo })),
        columnas: [C("proveedor", "Proveedor"), C("numero_factura", "Factura"), C("concepto", "Concepto"), C("fecha_vencimiento", "Vence", "fecha"), C("estado", "Estado"), C("total", "Total", "dinero", true), C("pagado", "Pagado", "dinero", true), C("saldo", "Saldo", "dinero", true)] };
    }
    case "pagos": {
      const d = await todas<Fila>(() => { const q = db.from("v_pagos_proveedores").select("*").gte("fecha", f.desde).lte("fecha", f.hasta); return (f.proveedor ? q.eq("proveedor_id", f.proveedor) : q).order("fecha").order("id"); });
      return { titulo, filas: d.map((x) => ({ ...x, metodo: METODOS[String(x.metodo)] })), columnas: [C("fecha", "Fecha", "fecha"), C("proveedor", "Proveedor"), C("concepto", "Concepto"), C("metodo", "Método"), C("referencia", "Referencia"), C("valor", "Valor", "dinero", true)] };
    }
    case "vallas": {
      const d = await filas<Fila>(db.rpc("rendimiento_vallas", { p_desde: f.desde, p_hasta: f.hasta }));
      return { titulo, filas: d, columnas: [C("codigo", "Código"), C("nombre", "Valla"), C("dias_alquilada", "Días alquilada", "numero"), C("ocupacion_pct", "Ocupación", "porcentaje"), C("facturado", "Facturado", "dinero", true), C("recaudado", "Recaudado", "dinero", true)] };
    }
    case "contratos": {
      const d = await todas<Contrato>(() => {
        let q = db.from("v_contratos").select("*").lte("fecha_inicio", f.hasta).gte("fecha_fin", f.desde);
        if (f.cliente) q = q.eq("cliente_id", f.cliente);
        if (f.estado) q = q.eq("estado", f.estado);
        return q.order("fecha_fin").order("id");
      });
      return { titulo, filas: d.map((x) => ({ numero: x.numero, cliente: x.cliente, vallas: x.vallas, fecha_inicio: x.fecha_inicio, fecha_fin: x.fecha_fin, estado: nombreEstado(x.estado), valor_total: x.valor_total })),
        columnas: [C("numero", "Contrato"), C("cliente", "Cliente"), C("vallas", "Vallas"), C("fecha_inicio", "Inicio", "fecha"), C("fecha_fin", "Fin", "fecha"), C("estado", "Estado"), C("valor_total", "Valor con IVA", "dinero", true)] };
    }
    case "impuestos": {
      const d = await todas<Liquidacion>(() => {
        const q = db.from("v_liquidaciones").select("*").gte("fecha_limite", f.desde).lte("fecha_limite", f.hasta);
        return (f.estado ? q.eq("estado", f.estado) : q).order("fecha_limite").order("id");
      });
      return { titulo, filas: d.map((x) => ({ tipo: x.tipo, periodo: x.periodo, asociado: x.valla ?? x.vehiculo, fecha_limite: x.fecha_limite, estado: nombreEstado(x.estado), fecha_pago: x.fecha_pago, valor: x.valor })),
        columnas: [C("tipo", "Impuesto"), C("periodo", "Periodo"), C("asociado", "Valla o vehículo"), C("fecha_limite", "Fecha límite", "fecha"), C("estado", "Estado"), C("fecha_pago", "Pagado el", "fecha"), C("valor", "Valor", "dinero", true)] };
    }
  }
}

export const totales = (i: Informe): Record<string, number> =>
  Object.fromEntries(i.columnas.filter((c) => c.sumar).map((c) => [c.clave, i.filas.reduce((t, f) => t + Number(f[c.clave] ?? 0), 0)]));
