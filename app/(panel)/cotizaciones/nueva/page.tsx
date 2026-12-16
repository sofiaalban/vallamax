import { EditorCotizacion } from "@/components/editores";
import { Pagina, Panel } from "@/components/ui";
import { guardarCotizacion } from "@/lib/acciones/comercial";
import { type Busqueda, obtenerConfiguracion, opciones, texto } from "@/lib/datos";
import { hoy } from "@/lib/formato";
import { catalogoVallas } from "@/lib/opciones";
import { exigir } from "@/lib/sesion";

export const metadata = { title: "Nueva cotización" };
export default async function NuevaCotizacion({ searchParams }: { searchParams: Busqueda }) {
  await exigir("operacion");
  const [p, config, clientes, vallas] = await Promise.all([searchParams, obtenerConfiguracion(), opciones("clientes"), catalogoVallas()]);
  return (
    <Pagina titulo="Nueva cotización">
      <Panel><EditorCotizacion accion={guardarCotizacion.bind(null, null)} clientes={clientes} vallas={vallas} config={config} hoy={hoy()} clienteId={texto(p.cliente)} /></Panel>
    </Pagina>
  );
}
