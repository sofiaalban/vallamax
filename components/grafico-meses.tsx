"use client";
import { useState } from "react";
import { mesCorto, pesos } from "@/lib/formato";

const millones = (v: number) => (v === 0 ? "0" : `${(v / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 })} M`);

/** Invoiced vs collected per month. Same scale for both, with a table for exact values. */
export function GraficoMeses({ datos }: { datos: { mes: string; facturado: number; recaudado: number }[] }) {
  const [activo, setActivo] = useState<number | null>(null);
  const maximo = Math.max(...datos.flatMap((d) => [d.facturado, d.recaudado]), 1);
  const base = 10 ** Math.floor(Math.log10(maximo));
  const techo = [1, 2, 2.5, 5, 10].map((m) => m * base).find((t) => t >= maximo)!;
  const series = [["facturado", "Facturado", "var(--color-serie-1)"], ["recaudado", "Recaudado", "var(--color-serie-2)"]] as const;
  const vacio = datos.every((d) => !d.facturado && !d.recaudado);
  if (vacio) return <p className="py-6 text-gris">Aquí verás cada mes lo facturado y lo recaudado, cuando emitas la primera factura.</p>;
  return (
    <div>
      <ul className="mb-3 flex gap-5 text-sm">{series.map(([k, t, c]) => <li key={k} className="flex items-center gap-2"><span className="size-3 rounded-sm" style={{ background: c }} />{t}</li>)}</ul>
      <div className="relative grid grid-cols-[3.2rem_1fr] text-sm text-gris" onMouseLeave={() => setActivo(null)}>
        <div className="cifra relative h-48">{[1, 0.5, 0].map((p) => <span key={p} className="absolute right-2 -translate-y-1/2" style={{ top: `${(1 - p) * 100}%` }}>{millones(techo * p)}</span>)}</div>
        <div className="relative flex h-48 border-b border-asfalto/60">
          {[0, 0.5].map((p) => <span key={p} className="absolute inset-x-0 border-t border-borde" style={{ top: `${p * 100}%` }} />)}
          {datos.map((d, i) => (
            <button key={d.mes} type="button" onMouseEnter={() => setActivo(i)} onFocus={() => setActivo(i)} onBlur={() => setActivo(null)}
              aria-label={`${mesCorto(d.mes)}: facturado ${pesos(d.facturado)}, recaudado ${pesos(d.recaudado)}`}
              className={`relative flex h-full flex-1 cursor-default items-end justify-center gap-0.5 ${activo === i ? "bg-niebla" : ""}`}>
              {series.map(([k, , c]) => <span key={k} className="w-full max-w-5 rounded-t" style={{ background: c, height: `${(d[k] / techo) * 100}%` }} />)}
              {activo === i && (
                <span className={`cifra pointer-events-none absolute top-0 z-10 rounded-md bg-asfalto px-3 pt-2 pb-1.5 text-left whitespace-nowrap text-white ${i > datos.length / 2 ? "right-full mr-1" : "left-full ml-1"}`}>
                  <span className="block font-semibold capitalize">{mesCorto(d.mes)} {d.mes.slice(0, 4)}</span>
                  <span className="block">Facturado {pesos(d.facturado)}</span><span className="block">Recaudado {pesos(d.recaudado)}</span>
                </span>
              )}
            </button>
          ))}
        </div>
        <span />
        <div className="flex">{datos.map((d) => <span key={d.mes} className="flex-1 pt-1.5 text-center capitalize">{mesCorto(d.mes)}</span>)}</div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="enlace w-fit">Ver como tabla</summary>
        <table className="tabla mt-2"><thead><tr><th>Mes</th><th className="der">Facturado</th><th className="der">Recaudado</th></tr></thead>
          <tbody>{datos.map((d) => <tr key={d.mes}><td className="capitalize">{mesCorto(d.mes)} {d.mes.slice(0, 4)}</td><td className="der">{pesos(d.facturado)}</td><td className="der">{pesos(d.recaudado)}</td></tr>)}</tbody></table>
      </details>
    </div>
  );
}
