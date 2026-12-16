import { redirect } from "next/navigation";
import { EditorCotizacion } from "@/components/editores";
import { Pagina, Panel } from "@/components/ui";
import { guardarCotizacion } from "@/lib/acciones/comercial";
import { filas, obtenerConfiguracion, opciones, porId } from "@/lib/datos";
import { hoy } from "@/lib/formato";
import { catalogoVallas } from "@/lib/opciones";
import { exigir } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Cotizacion, CotizacionItem } from "@/lib/tipos";

export default async function EditarCotizacion({ params }: { params: Promise<{ id: string }> }) {
  await exigir("operacion");
  const { id } = await params;
  const c = await porId<Cotizacion>("v_cotizaciones", id);
  if (c.estado_base !== "borrador") redirect(`/cotizaciones/${id}`);
  const db = await crearCliente();
  const [config, clientes, vallas, items] = await Promise.all([obtenerConfiguracion(), opciones("clientes"), catalogoVallas(),
    filas<CotizacionItem>(db.from("cotizacion_items").select("*").eq("cotizacion_id", id).order("orden"))]);
  return (
    <Pagina titulo={`Editar ${c.numero}`}>
      <Panel><EditorCotizacion accion={guardarCotizacion.bind(null, id)} clientes={clientes} vallas={vallas} config={config} hoy={hoy()} inicial={{ ...c, items }} /></Panel>
    </Pagina>
  );
}
