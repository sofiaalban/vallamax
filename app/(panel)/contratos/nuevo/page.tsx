import { EditorContrato } from "@/components/editores";
import { Pagina, Panel } from "@/components/ui";
import { crearContrato } from "@/lib/acciones/comercial";
import { type Busqueda, obtenerConfiguracion, opciones, texto } from "@/lib/datos";
import { hoy } from "@/lib/formato";
import { catalogoVallas } from "@/lib/opciones";
import { exigir } from "@/lib/sesion";

export const metadata = { title: "Nuevo contrato" };
export default async function NuevoContrato({ searchParams }: { searchParams: Busqueda }) {
  await exigir("operacion");
  const [p, config, clientes, vallas] = await Promise.all([searchParams, obtenerConfiguracion(), opciones("clientes"), catalogoVallas()]);
  return (
    <Pagina titulo="Nuevo contrato de alquiler" detalle="Reserva las vallas y programa las facturas de cada periodo">
      <Panel><EditorContrato accion={crearContrato} clientes={clientes} vallas={vallas} config={config} hoy={hoy()} clienteId={texto(p.cliente)} vallaId={texto(p.valla)} /></Panel>
    </Pagina>
  );
}
