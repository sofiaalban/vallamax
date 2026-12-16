import type { Informe } from "./informes";

/** One CSV cell. Text that starts like a formula gets a quote, so Excel never executes it. */
export function celda(v: string | number | null | undefined) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v).replace(".", ","); // decimal comma, as Excel expects in Colombia
  const seguro = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[";\n\r]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro;
}

/** Semicolons and a BOM: Excel in Spanish opens it with columns and accents in place. */
export const aCsv = (i: Pick<Informe, "columnas" | "filas">) =>
  "﻿" + [i.columnas.map((c) => celda(c.titulo)), ...i.filas.map((f) => i.columnas.map((c) => celda(f[c.clave])))].map((l) => l.join(";")).join("\r\n") + "\r\n";
