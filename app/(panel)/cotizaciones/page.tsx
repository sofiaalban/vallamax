import Link from "next/link";
import { TablaCotizaciones } from "@/components/listas";
import { Filtros, Pagina, Paginacion, Panel } from "@/components/ui";
import { type Busqueda, busqueda, paginar, texto } from "@/lib/datos";
import { estados } from "@/lib/etiquetas";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Cotizacion } from "@/lib/tipos";

export const metadata = { title: "Cotizaciones" };
const ESTADOS_LISTA = estados("borrador", "enviada", "aprobada", "rechazada", "vencida");

export default async function Lista({ searchParams }: { searchParams: Busqueda }) {
  const p = await searchParams;
  const [q, estado] = [texto(p.q), texto(p.estado)];
  const pagina = Math.max(1, Number(texto(p.p)) || 1);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  let consulta = db.from("v_cotizaciones").select("*", { count: "exact" }).order("created_at", { ascending: false }).order("id");
  if (q) consulta = consulta.or(busqueda(q, ["numero", "cliente"]));
  if (estado in ESTADOS_LISTA) consulta = consulta.eq("estado", estado);
  const { filas, total } = await paginar<Cotizacion>(consulta, pagina);
  return (
    <Pagina titulo="Cotizaciones" acciones={puede(perfil, "operacion") && <Link href="/cotizaciones/nueva" className="btn btn-primario">Nueva cotización</Link>}>
      <Panel>
        <Filtros q={q} placeholder="Número o cliente" selects={[{ nombre: "estado", etiqueta: "Estado", valor: estado, opciones: ESTADOS_LISTA }]} />
        <TablaCotizaciones filas={filas} vacio={q || estado ? "Nada coincide con ese filtro." : "Crea la primera cotización para un cliente."} />
        <Paginacion pagina={pagina} total={total} parametros={{ q, estado }} />
      </Panel>
    </Pagina>
  );
}
