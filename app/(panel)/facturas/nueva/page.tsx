import { EditorFactura } from "@/components/editores";
import { Pagina, Panel } from "@/components/ui";
import { crearFactura } from "@/lib/acciones/comercial";
import { type Busqueda, obtenerConfiguracion, opciones, texto } from "@/lib/datos";
import { hoy } from "@/lib/formato";
import { exigir } from "@/lib/sesion";

export const metadata = { title: "Nueva factura" };
export default async function NuevaFactura({ searchParams }: { searchParams: Busqueda }) {
  await exigir("finanzas");
  const [p, config, clientes] = await Promise.all([searchParams, obtenerConfiguracion(), opciones("clientes")]);
  return (
    <Pagina titulo="Nueva factura" detalle="Para servicios sin alquiler. Las facturas de alquiler se crean solas con el contrato.">
      <Panel><EditorFactura accion={crearFactura} clientes={clientes} config={config} hoy={hoy()} clienteId={texto(p.cliente)} /></Panel>
    </Pagina>
  );
}
