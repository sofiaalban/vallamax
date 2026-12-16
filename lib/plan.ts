import { MESES_PERIODO } from "./etiquetas";
import { sumarDias, sumarMeses } from "./formato";
import type { Periodicidad } from "./tipos";

/**
 * Preview of the invoices a contract will create. The real ones are made by armar_contrato() in
 * the database; tests/plan.test.ts checks that both give the same result.
 */
export function planFacturas(inicio: string, periodicidad: Periodicidad, ivaPct: number, vallas: { meses: number; canon_mensual: number }[], servicios: number) {
  const meses = Math.max(0, ...vallas.map((v) => v.meses));
  const paso = MESES_PERIODO[periodicidad] ?? meses;
  if (!inicio || !meses || !paso) return [];
  return Array.from({ length: Math.ceil(meses / paso) }, (_, k) => {
    const [a, b] = [k * paso, (k + 1) * paso];
    const subtotal = vallas.reduce((t, v) => t + Math.round(Math.max(0, Math.min(b, v.meses) - a) * v.canon_mensual), k === 0 ? servicios : 0);
    return { desde: sumarMeses(inicio, a), hasta: sumarDias(sumarMeses(inicio, Math.min(b, meses)), -1), total: subtotal + Math.round((subtotal * ivaPct) / 100) };
  });
}
