import Link from "next/link";
import { TablaAlquileres } from "@/components/listas";
import { Filtros, Pagina, Paginacion, Panel } from "@/components/ui";
import { type Busqueda, busqueda, paginar, texto } from "@/lib/datos";
import { estados } from "@/lib/etiquetas";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Alquiler } from "@/lib/tipos";

export const metadata = { title: "Alquileres" };
const ESTADOS_LISTA = estados("activo", "programado", "finalizado", "anulado");

export default async function Lista({ searchParams }: { searchParams: Busqueda }) {
  const p = await searchParams;
  const [q, estado] = [texto(p.q), texto(p.estado)];
  const pagina = Math.max(1, Number(texto(p.p)) || 1);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  let consulta = db.from("v_alquileres").select("*", { count: "exact" }).order("fecha_inicio", { ascending: false }).order("id");
  if (q) consulta = consulta.or(busqueda(q, ["codigo", "valla", "cliente", "contrato"]));
  if (estado in ESTADOS_LISTA) consulta = consulta.eq("estado", estado);
  const { filas, total } = await paginar<Alquiler>(consulta, pagina);
  return (
    <Pagina titulo="Alquileres" acciones={puede(perfil, "operacion") && <Link href="/contratos/nuevo" className="btn btn-primario">Nuevo alquiler</Link>}>
      <Panel>
        <Filtros q={q} placeholder="Valla, cliente o contrato" selects={[{ nombre: "estado", etiqueta: "Estado", valor: estado, opciones: ESTADOS_LISTA }]} />
        <TablaAlquileres filas={filas} vacio={q || estado ? "Nada coincide con ese filtro." : "Los alquileres se crean con su contrato y sus facturas."} />
        <Paginacion pagina={pagina} total={total} parametros={{ q, estado }} />
      </Panel>
    </Pagina>
  );
}
