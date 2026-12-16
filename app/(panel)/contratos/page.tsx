import Link from "next/link";
import { TablaContratos } from "@/components/listas";
import { Filtros, Pagina, Paginacion, Panel } from "@/components/ui";
import { type Busqueda, busqueda, paginar, texto } from "@/lib/datos";
import { estados } from "@/lib/etiquetas";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Contrato } from "@/lib/tipos";

export const metadata = { title: "Contratos" };
const ESTADOS_LISTA = estados("por_vencer", "vigente", "programado", "finalizado", "cancelado");

export default async function Lista({ searchParams }: { searchParams: Busqueda }) {
  const p = await searchParams;
  const [q, estado] = [texto(p.q), texto(p.estado)];
  const pagina = Math.max(1, Number(texto(p.p)) || 1);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  let consulta = db.from("v_contratos").select("*", { count: "exact" }).order("fecha_fin", { ascending: false }).order("id");
  if (q) consulta = consulta.or(busqueda(q, ["numero", "cliente", "vallas"]));
  if (estado in ESTADOS_LISTA) consulta = consulta.eq("estado", estado);
  const { filas, total } = await paginar<Contrato>(consulta, pagina);
  return (
    <Pagina titulo="Contratos" acciones={puede(perfil, "operacion") && <Link href="/contratos/nuevo" className="btn btn-primario">Nuevo contrato</Link>}>
      <Panel>
        <Filtros q={q} placeholder="Número, cliente o valla" selects={[{ nombre: "estado", etiqueta: "Estado", valor: estado, opciones: ESTADOS_LISTA }]} />
        <TablaContratos filas={filas} vacio={q || estado ? "Nada coincide con ese filtro." : "Crea un contrato, o convierte una cotización aprobada."} />
        <Paginacion pagina={pagina} total={total} parametros={{ q, estado }} />
      </Panel>
    </Pagina>
  );
}
