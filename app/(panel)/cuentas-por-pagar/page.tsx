import Link from "next/link";
import { TablaCuentas } from "@/components/listas";
import { Filtros, Pagina, Paginacion, Panel } from "@/components/ui";
import { type Busqueda, busqueda, paginar, texto } from "@/lib/datos";
import { estados } from "@/lib/etiquetas";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { CuentaPorPagar } from "@/lib/tipos";

export const metadata = { title: "Cuentas por pagar" };
// By default only what still needs work; otherwise old paid records would fill the first page.
const ESTADOS_LISTA = { ...estados("vencida", "pendiente", "parcial", "pagada"), todas: "Todas" };

export default async function Lista({ searchParams }: { searchParams: Busqueda }) {
  const p = await searchParams;
  const [q, estado] = [texto(p.q), texto(p.estado)];
  const pagina = Math.max(1, Number(texto(p.p)) || 1);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  let consulta = db.from("v_cuentas_por_pagar").select("*", { count: "exact" }).order("fecha_vencimiento", { ascending: true }).order("id");
  if (q) consulta = consulta.or(busqueda(q, ["concepto", "proveedor", "numero_factura"]));
  if (!(estado in ESTADOS_LISTA)) consulta = consulta.not("estado", "in", "(pagada)");
  else if (estado !== "todas") consulta = consulta.eq("estado", estado);
  const { filas, total } = await paginar<CuentaPorPagar>(consulta, pagina);
  return (
    <Pagina titulo="Cuentas por pagar" acciones={puede(perfil, "finanzas") && <Link href="/cuentas-por-pagar/nuevo" className="btn btn-primario">Nueva cuenta por pagar</Link>}>
      <Panel>
        <Filtros q={q} placeholder="Concepto, proveedor o factura" selects={[{ nombre: "estado", etiqueta: "Estado", valor: estado, opciones: ESTADOS_LISTA, vacio: "Por atender" }]} />
        <TablaCuentas filas={filas} vacio={q || estado ? "Nada coincide con ese filtro." : "Nada por atender. Registra aquí las facturas que te cobran los proveedores."} />
        <Paginacion pagina={pagina} total={total} parametros={{ q, estado }} />
      </Panel>
    </Pagina>
  );
}
