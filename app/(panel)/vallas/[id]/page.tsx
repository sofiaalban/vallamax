import Link from "next/link";
import { BotonAccion } from "@/components/formulario";
import { TablaAlquileres, TablaCuentas } from "@/components/listas";
import { Aviso, Datos, Insignia, Pagina, Panel, Tabla } from "@/components/ui";
import { VallaDibujo } from "@/components/valla-dibujo";
import { eliminar } from "@/lib/acciones/entidades";
import { filas, porId } from "@/lib/datos";
import { ESTRUCTURAS } from "@/lib/etiquetas";
import { fecha, hoy, numero, pesos } from "@/lib/formato";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Alquiler, CuentaPorPagar, EstadoValla, Valla } from "@/lib/tipos";

interface Cambio { id: string; anterior: EstadoValla | null; nuevo: EstadoValla; created_at: string }

export default async function VallaPagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await porId<Valla>("v_vallas", id);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  const [alquileres, cambios, gastos] = await Promise.all([
    filas<Alquiler>(db.from("v_alquileres").select("*").eq("valla_id", id).order("fecha_inicio", { ascending: false }).limit(100)),
    filas<Cambio>(db.from("valla_historial").select("*").eq("valla_id", id).order("created_at", { ascending: false }).limit(50)),
    filas<CuentaPorPagar>(db.from("v_cuentas_por_pagar").select("*").eq("valla_id", id).order("fecha", { ascending: false }).limit(50)),
  ]);
  const opera = puede(perfil, "operacion");
  return (
    <Pagina titulo={`${v.codigo}, ${v.nombre}`} detalle={v.ubicacion} acciones={<>
      {opera && v.estado !== "inactiva" && <Link href={`/contratos/nuevo?valla=${id}`} className="btn btn-primario">Alquilar</Link>}
      {opera && <Link href={`/vallas/${id}/editar`} className="btn">Editar</Link>}
      {puede(perfil, "admin") && <BotonAccion accion={eliminar.bind(null, "vallas", id)} confirmar="¿Eliminar esta valla?" clase="btn btn-peligro">Eliminar</BotonAccion>}</>}>
      {v.por_vencer && v.contrato_id && <Aviso>El contrato <Link className="font-semibold underline" href={`/contratos/${v.contrato_id}`}>{v.contrato}</Link> termina el {fecha(v.alquilada_hasta)}. Es momento de ofrecer la renovación a {v.cliente}.</Aviso>}
      <Panel>
        <div className="grid gap-6 md:grid-cols-[auto_1fr]">
          <div className="flex items-end justify-center border-b-4 border-asfalto/80 px-6 md:self-start"><VallaDibujo valla={v} /></div>
          <Datos items={[["Estado", <Insignia key="e" estado={v.estado} />], ["Canon mensual sin IVA", <strong key="c" className="cifra">{pesos(v.canon_mensual)}</strong>], ["Medidas", `${numero(v.ancho_m)} x ${numero(v.alto_m)} m (${numero(v.area_m2)} m²)`],
            ["Estructura", ESTRUCTURAS[v.tipo_estructura]], ["Iluminación", v.iluminada ? "Sí" : "No"], ["Referencia", v.referencia],
            ["Cliente actual", v.cliente_id && <Link key="cl" className="enlace" href={`/clientes/${v.cliente_id}`}>{v.cliente}</Link>], ["Alquilada hasta", v.alquilada_hasta && fecha(v.alquilada_hasta)],
            ["Mapa", v.latitud !== null && v.longitud !== null && <a key="m" className="enlace" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${v.latitud},${v.longitud}`}>Ver en Google Maps</a> || ""],
            ...(v.notas ? [["Notas", v.notas] as [string, string]] : [])]} />
        </div>
      </Panel>
      <Panel titulo="Historial de ocupación"><TablaAlquileres filas={alquileres} vacio="Esta valla no se ha alquilado todavía." /></Panel>
      <Panel titulo="Gastos asociados"><TablaCuentas filas={gastos} vacio="No hay cuentas por pagar asociadas a esta valla." /></Panel>
      <Panel titulo="Cambios de estado operativo">
        <Tabla filas={cambios} vacio="Sin cambios." columnas={[{ titulo: "Fecha", celda: (c) => fecha(hoy(new Date(c.created_at))) }, { titulo: "Antes", celda: (c) => (c.anterior ? <Insignia estado={c.anterior} /> : "Registro inicial") }, { titulo: "Después", celda: (c) => <Insignia estado={c.nuevo} /> }]} />
      </Panel>
    </Pagina>
  );
}
