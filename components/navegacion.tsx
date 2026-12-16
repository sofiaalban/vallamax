"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Logo } from "./logo";

const GRUPOS: [string, [string, string][]][] = [
  ["", [["/", "Tablero"], ["/recordatorios", "Recordatorios"]]],
  ["Comercial", [["/clientes", "Clientes"], ["/cotizaciones", "Cotizaciones"], ["/contratos", "Contratos"], ["/alquileres", "Alquileres"]]],
  ["Inventario", [["/vallas", "Vallas"], ["/vehiculos", "Vehículos"]]],
  ["Finanzas", [["/facturas", "Facturas"], ["/cuentas-por-pagar", "Cuentas por pagar"], ["/proveedores", "Proveedores"], ["/impuestos", "Impuestos"], ["/informes", "Informes"]]],
  ["Sistema", [["/configuracion", "Configuración"]]],
];

function Enlaces({ avisos }: { avisos: number }) {
  const ruta = usePathname();
  return GRUPOS.map(([grupo, enlaces]) => (
    <div key={grupo} className="mb-2.5">
      {grupo && <p className="px-3 pb-1 text-sm text-white/75">{grupo}</p>}
      <ul>
        {enlaces.map(([href, texto]) => {
          const activo = href === "/" ? ruta === "/" : ruta.startsWith(href);
          return (
            <li key={href}>
              <Link href={href} prefetch={false} aria-current={activo ? "page" : undefined}
                className={`flex items-center justify-between rounded focus-visible:outline-linea px-3 pt-1.5 pb-1 font-semibold ${activo ? "bg-linea text-asfalto" : "text-white hover:bg-white/15"}`}>
                {texto}
                {href === "/recordatorios" && avisos > 0 && <span className={`rounded-full px-2 pt-0.5 text-sm leading-5 ${activo ? "bg-asfalto text-white" : "bg-linea text-asfalto"}`}>{avisos}<span className="sr-only"> por atender</span></span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  ));
}

// The menu is a road guide sign: the logo's blue, white inner line, yellow for "you are here".
export function Navegacion({ avisos, pie }: { avisos: number; pie: React.ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const ruta = usePathname();
  useEffect(() => { if (menu.current) menu.current.open = false; }, [ruta]);
  return (
    <>
      <aside className="no-imprimir sticky top-0 hidden h-dvh w-64 shrink-0 bg-via p-2 lg:block">
        <div className="flex h-full flex-col overflow-y-auto rounded-xl border-2 border-white/90 p-3">
          <div className="mb-3 px-1"><Logo clase="w-full" /></div>
          <nav aria-label="Principal" className="flex-1"><Enlaces avisos={avisos} /></nav>
          {pie}
        </div>
      </aside>
      <details ref={menu} className="no-imprimir sticky top-0 z-20 bg-via text-white lg:hidden">
        <summary className="flex list-none items-center justify-between px-4 py-2 [&::-webkit-details-marker]:hidden">
          <Logo clase="w-28" />
          <span className="rounded border-2 border-white px-3 pt-1 font-semibold">Menú{avisos > 0 && ` (${avisos})`}</span>
        </summary>
        <div className="max-h-[80dvh] overflow-y-auto px-3 pb-4"><nav aria-label="Principal"><Enlaces avisos={avisos} /></nav>{pie}</div>
      </details>
    </>
  );
}
