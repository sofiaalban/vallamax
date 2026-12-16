import Link from "next/link";
import { Filtros, Insignia, Pagina, Paginacion, Panel } from "@/components/ui";
import { VallaDibujo } from "@/components/valla-dibujo";
import { type Busqueda, busqueda, paginar, texto } from "@/lib/datos";
import { estados } from "@/lib/etiquetas";
import { fecha, numero, pesos } from "@/lib/formato";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Valla } from "@/lib/tipos";

export const metadata = { title: "Vallas" };
const ESTADOS_VALLA = estados("disponible", "alquilada", "reservada", "mantenimiento", "inactiva");

export default async function Vallas({ searchParams }: { searchParams: Busqueda }) {
  const p = await searchParams;
  const [q, estado] = [texto(p.q), texto(p.estado)];
  const pagina = Math.max(1, Number(texto(p.p)) || 1);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  let consulta = db.from("v_vallas").select("*", { count: "exact" }).order("codigo");
  if (q) consulta = consulta.or(busqueda(q, ["codigo", "nombre", "ubicacion", "referencia", "cliente"]));
  if (estado in ESTADOS_VALLA) consulta = consulta.eq("estado", estado);
  const { filas, total } = await paginar<Valla>(consulta, pagina);
  return (
    <Pagina titulo="Vallas" detalle="Dibujadas a escala, según sus medidas" acciones={puede(perfil, "operacion") && <Link href="/vallas/nuevo" className="btn btn-primario">Nueva valla</Link>}>
      <Panel>
        <Filtros q={q} placeholder="Código, ubicación o cliente" selects={[{ nombre: "estado", etiqueta: "Estado", valor: estado, opciones: ESTADOS_VALLA }]} />
        {filas.length === 0 && <p className="py-6 text-gris">{q || estado ? "Ninguna valla coincide con ese filtro." : "Registra la primera valla con sus medidas y su canon."}</p>}
        <ul className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
          {filas.map((v) => (
            <li key={v.id} className="flex flex-col border-b border-borde pt-4 pb-5">
              <div className="flex h-[122px] items-end justify-center border-b-4 border-asfalto/80"><VallaDibujo valla={v} /></div>
              <div className="mt-3 flex items-start justify-between gap-3">
                <Link href={`/vallas/${v.id}`} className="enlace min-w-0">{v.nombre}</Link>
                <Insignia estado={v.por_vencer && v.estado === "alquilada" ? "por_vencer" : v.estado} />
              </div>
              <p className="text-sm text-gris">{v.ubicacion}</p>
              <p className="cifra mt-2 text-sm">{numero(v.ancho_m)} x {numero(v.alto_m)} m, {numero(v.area_m2)} m²{v.iluminada && ", iluminada"}</p>
              <p className="cifra font-semibold">{pesos(v.canon_mensual)} al mes</p>
              {v.cliente && <p className="mt-1 text-sm">{v.cliente}, hasta el {fecha(v.alquilada_hasta)}</p>}
              {!v.cliente && v.proximo_inicio && <p className="mt-1 text-sm">Reservada desde el {fecha(v.proximo_inicio)}</p>}
            </li>
          ))}
        </ul>
        <Paginacion pagina={pagina} total={total} parametros={{ q, estado }} />
      </Panel>
    </Pagina>
  );
}
