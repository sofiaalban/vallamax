import Link from "next/link";
import { TablaFacturas } from "@/components/listas";
import { Filtros, Pagina, Paginacion, Panel } from "@/components/ui";
import { type Busqueda, busqueda, paginar, texto } from "@/lib/datos";
import { estados } from "@/lib/etiquetas";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Factura } from "@/lib/tipos";

export const metadata = { title: "Facturas" };
// By default only what still needs work; otherwise old paid records would fill the first page.
const ESTADOS_LISTA = { ...estados("vencida", "pendiente", "parcial", "programada", "pagada", "anulada"), todas: "Todas" };

export default async function Lista({ searchParams }: { searchParams: Busqueda }) {
  const p = await searchParams;
  const [q, estado] = [texto(p.q), texto(p.estado)];
  const pagina = Math.max(1, Number(texto(p.p)) || 1);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  let consulta = db.from("v_facturas").select("*", { count: "exact" }).order("fecha_emision", { ascending: true }).order("id");
  if (q) consulta = consulta.or(busqueda(q, ["numero", "cliente", "contrato"]));
  if (!(estado in ESTADOS_LISTA)) consulta = consulta.not("estado", "in", "(pagada,anulada)");
  else if (estado !== "todas") consulta = consulta.eq("estado", estado);
  const { filas, total } = await paginar<Factura>(consulta, pagina);
  return (
    <Pagina titulo="Facturas" acciones={puede(perfil, "finanzas") && <Link href="/facturas/nueva" className="btn btn-primario">Nueva factura</Link>}>
      <Panel>
        <Filtros q={q} placeholder="Número, cliente o contrato" selects={[{ nombre: "estado", etiqueta: "Estado", valor: estado, opciones: ESTADOS_LISTA, vacio: "Por atender" }]} />
        <TablaFacturas filas={filas} vacio={q || estado ? "Nada coincide con ese filtro." : "Nada por atender. Las facturas aparecen aquí al crear un contrato."} />
        <Paginacion pagina={pagina} total={total} parametros={{ q, estado }} />
      </Panel>
    </Pagina>
  );
}
