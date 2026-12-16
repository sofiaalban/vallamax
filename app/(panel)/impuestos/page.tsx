import Link from "next/link";
import { TablaLiquidaciones } from "@/components/listas";
import { Filtros, Pagina, Paginacion, Panel } from "@/components/ui";
import { type Busqueda, busqueda, paginar, texto } from "@/lib/datos";
import { estados } from "@/lib/etiquetas";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Liquidacion } from "@/lib/tipos";

export const metadata = { title: "Impuestos" };
// By default only what still needs work; otherwise old paid records would fill the first page.
const ESTADOS_LISTA = { ...estados("calculada", "pendiente_pago", "pagada"), todas: "Todas" };

export default async function Lista({ searchParams }: { searchParams: Busqueda }) {
  const p = await searchParams;
  const [q, estado] = [texto(p.q), texto(p.estado)];
  const pagina = Math.max(1, Number(texto(p.p)) || 1);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  let consulta = db.from("v_liquidaciones").select("*", { count: "exact" }).order("fecha_limite", { ascending: true }).order("id");
  if (q) consulta = consulta.or(busqueda(q, ["tipo", "periodo", "valla", "vehiculo"]));
  if (!(estado in ESTADOS_LISTA)) consulta = consulta.not("estado", "in", "(pagada)");
  else if (estado !== "todas") consulta = consulta.eq("estado", estado);
  const { filas, total } = await paginar<Liquidacion>(consulta, pagina);
  return (
    <Pagina titulo="Impuestos" acciones={puede(perfil, "finanzas") && <Link href="/impuestos/nuevo" className="btn btn-primario">Nueva liquidación</Link>}>
      <Panel>
        <Filtros q={q} placeholder="Impuesto, periodo, valla o placa" selects={[{ nombre: "estado", etiqueta: "Estado", valor: estado, opciones: ESTADOS_LISTA, vacio: "Por atender" }]} />
        <TablaLiquidaciones filas={filas} vacio={q || estado ? "Nada coincide con ese filtro." : "Nada por atender. Registra la primera liquidación. Antes, confirma las tarifas en Configuración."} />
        <Paginacion pagina={pagina} total={total} parametros={{ q, estado }} />
      </Panel>
    </Pagina>
  );
}
