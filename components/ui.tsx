import Link from "next/link";
import type { ReactNode } from "react";
import { POR_PAGINA } from "@/lib/datos";
import { ESTADOS, type Tono } from "@/lib/etiquetas";

const TONOS: Record<Tono, string> = {
  verde: "bg-verde-suave text-verde-tinta", amarillo: "bg-amarillo-suave text-amarillo-tinta", rojo: "bg-rojo-suave text-rojo-tinta",
  azul: "bg-azul-suave text-azul-tinta", gris: "bg-gris-suave text-gris",
};

export function Insignia({ estado, texto, tono }: { estado?: string; texto?: string; tono?: Tono }) {
  const [t, c] = ESTADOS[estado ?? ""] ?? [estado ?? "", "gris"];
  return <span className={`inline-block rounded px-2 pt-1 pb-0.5 text-sm leading-tight font-semibold whitespace-nowrap ${TONOS[tono ?? c]}`}>{texto ?? t}</span>;
}

export function Pagina({ titulo, detalle, acciones, children }: { titulo: ReactNode; detalle?: ReactNode; acciones?: ReactNode; children: ReactNode }) {
  return (
    <>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-3xl leading-tight">{titulo}</h1>
          {detalle && <div className="mt-1 text-gris">{detalle}</div>}
        </div>
        {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
      </header>
      <div className="space-y-6">{children}</div>
    </>
  );
}

export function Panel({ titulo, accion, children, id }: { titulo?: ReactNode; accion?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="min-w-0 rounded-lg border border-borde bg-white p-4 sm:p-5">
      {titulo && (
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl">{titulo}</h2>
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}

export function Aviso({ tono = "amarillo", children }: { tono?: Tono; children: ReactNode }) {
  return <div className={`rounded-md px-4 pt-3 pb-2.5 ${TONOS[tono]}`}>{children}</div>;
}

export interface ColumnaTabla<T> { titulo: string; celda: (f: T) => ReactNode; der?: boolean }

export function Tabla<T extends { id: string }>({ columnas, filas, vacio }: { columnas: ColumnaTabla<T>[]; filas: T[]; vacio: ReactNode }) {
  if (!filas.length) return <div className="py-6 text-gris">{vacio}</div>;
  return (
    <div className="overflow-x-auto">
      <table className="tabla tabla-movil">
        <thead><tr>{columnas.map((c) => <th key={c.titulo} scope="col" className={c.der ? "der" : ""}>{c.titulo}</th>)}</tr></thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.id}>{columnas.map((c) => <td key={c.titulo} data-titulo={c.titulo} className={c.der ? "der" : ""}>{c.celda(f)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Datos({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([t, v]) => (
        <div key={t} className="min-w-0">
          <dt className="text-sm text-gris">{t}</dt>
          <dd className="font-medium break-words">{v === "" || v === null || v === undefined ? <span className="font-normal text-gris">Sin dato</span> : v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Search and filters: a plain GET form, so every filtered list has its own URL. */
export function Filtros({ q, placeholder, selects = [] }: { q?: string; placeholder?: string; selects?: { nombre: string; etiqueta: string; valor: string; opciones: Record<string, string>; vacio?: string }[] }) {
  return (
    <form className="mb-4 flex flex-wrap items-end gap-3">
      {placeholder && (
        <label className="min-w-52 flex-1"><span className="etiqueta">Buscar</span>
          <input type="search" name="q" defaultValue={q} placeholder={placeholder} className="entrada" /></label>
      )}
      {selects.map((s) => (
        <label key={s.nombre} className="w-full sm:w-auto"><span className="etiqueta">{s.etiqueta}</span>
          <select name={s.nombre} defaultValue={s.valor} className="entrada">
            <option value="">{s.vacio ?? "Todos"}</option>
            {Object.entries(s.opciones).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select></label>
      ))}
      <button className="btn">Filtrar</button>
    </form>
  );
}

export function Paginacion({ pagina, total, parametros }: { pagina: number; total: number; parametros: Record<string, string> }) {
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  if (paginas === 1) return null;
  const url = (p: number) => `?${new URLSearchParams({ ...Object.fromEntries(Object.entries(parametros).filter(([, v]) => v)), p: String(p) })}`;
  return (
    <nav aria-label="Páginas" className="mt-4 flex items-center justify-between">
      {pagina > 1 ? <Link className="btn btn-corto" href={url(pagina - 1)}>Anterior</Link> : <span />}
      <span className="text-sm text-gris">Página {pagina} de {paginas}</span>
      {pagina < paginas ? <Link className="btn btn-corto" href={url(pagina + 1)}>Siguiente</Link> : <span />}
    </nav>
  );
}

/** A secondary form that stays closed until someone needs it. */
export function Desplegable({ titulo, children, peligro }: { titulo: string; children: ReactNode; peligro?: boolean }) {
  return (
    <details className="group">
      <summary className={`btn list-none [&::-webkit-details-marker]:hidden ${peligro ? "btn-peligro" : ""}`}>{titulo}</summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}
