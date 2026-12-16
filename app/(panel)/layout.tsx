import Link from "next/link";
import { Navegacion } from "@/components/navegacion";
import { salir } from "@/lib/acciones/sistema";
import { ROLES } from "@/lib/etiquetas";
import { hoy, sumarDias } from "@/lib/formato";
import { obtenerPerfil } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";

export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  const perfil = await obtenerPerfil();
  const supabase = await crearCliente();
  const { count } = await supabase.from("recordatorios").select("id", { count: "exact", head: true })
    .eq("estado", "pendiente").lte("fecha_objetivo", sumarDias(hoy(), 1));
  const pie = (
    <div className="flex items-end justify-between gap-2 border-t border-white/40 px-3 pt-3 text-white">
      <Link href="/configuracion" className="min-w-0"><span className="block truncate font-semibold">{perfil.nombre || perfil.email}</span><span className="text-sm text-white/75">{ROLES[perfil.rol]}</span></Link>
      <form action={salir}><button className="rounded px-2 pt-1 text-sm font-semibold underline underline-offset-4">Salir</button></form>
    </div>
  );
  return (
    <div className="lg:flex">
      <Navegacion avisos={count ?? 0} pie={pie} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8"><div className="mx-auto max-w-6xl">{children}</div></main>
    </div>
  );
}
