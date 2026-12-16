import type { ReactNode } from "react";
import { numero, pesos } from "@/lib/formato";
import type { Configuracion } from "@/lib/tipos";
import { Logo } from "./logo";

export function Membrete({ empresa: e, titulo, numero: n, children }: { empresa: Configuracion; titulo: string; numero?: string; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-start justify-between gap-6 border-b-4 border-linea pb-5">
      <div>
        <Logo clase="w-56" />
        <p className="mt-2 font-bold">{e.razon_social}</p>
        <p className="text-sm leading-snug text-gris">{e.nit && <>NIT {e.nit}<br /></>}{[e.direccion, e.ciudad].filter(Boolean).join(", ")}<br />{[e.telefono, e.correo].filter(Boolean).join(", ")}</p>
      </div>
      <div className="text-right"><h1 className="text-2xl leading-tight">{titulo}</h1>{n && <p className="text-lg font-semibold">{n}</p>}<div className="mt-1 text-sm text-gris">{children}</div></div>
    </header>
  );
}

export function Detalle({ lineas }: { lineas: { id: string; descripcion: string; cantidad: string; valor: number; total: number }[] }) {
  return (
    <table className="tabla my-6">
      <thead><tr><th>Descripción</th><th className="der">Cantidad</th><th className="der">Valor unitario</th><th className="der">Total</th></tr></thead>
      <tbody>{lineas.map((l) => <tr key={l.id}><td>{l.descripcion}</td><td className="der">{l.cantidad}</td><td className="der">{pesos(l.valor)}</td><td className="der">{pesos(l.total)}</td></tr>)}</tbody>
    </table>
  );
}

export function TotalesDocumento({ subtotal, ivaPct, iva, total, children }: { subtotal: number; ivaPct: number; iva: number; total: number; children?: ReactNode }) {
  return (
    <dl className="cifra no-cortar ml-auto grid max-w-xs grid-cols-2 gap-y-1 text-right">
      <dt className="text-left">Subtotal</dt><dd>{pesos(subtotal)}</dd><dt className="text-left">IVA {numero(ivaPct)} %</dt><dd>{pesos(iva)}</dd>
      <dt className="border-t-2 border-asfalto pt-2 text-left text-lg font-bold">Total</dt><dd className="border-t-2 border-asfalto pt-2 text-lg font-bold">{pesos(total)}</dd>{children}
    </dl>
  );
}
