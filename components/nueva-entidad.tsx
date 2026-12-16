import { guardarEntidad } from "@/lib/acciones/entidades";
import { type Busqueda, texto } from "@/lib/datos";
import { type ClaveEntidad, ENTIDADES } from "@/lib/entidades";
import { opcionesDe } from "@/lib/opciones";
import { exigir } from "@/lib/sesion";
import { FormularioCampos } from "./formulario";
import { Pagina, Panel } from "./ui";

/** "New" page for any record in lib/entidades.ts. Each module has its own /nuevo file that calls it. */
export async function NuevaEntidad({ clave, searchParams }: { clave: ClaveEntidad; searchParams: Busqueda }) {
  const e = ENTIDADES[clave];
  await exigir(e.permiso);
  const busqueda = await searchParams;
  // A link such as /cuentas-por-pagar/nuevo?proveedor_id=... arrives with that field filled in.
  const valores = Object.fromEntries(e.campos.filter((c) => c.relacion && busqueda[c.nombre]).map((c) => [c.nombre, texto(busqueda[c.nombre])]));
  return (
    <Pagina titulo={e.nuevo}>
      <Panel><FormularioCampos accion={guardarEntidad.bind(null, clave, null)} campos={e.campos} valores={valores} opciones={await opcionesDe(e.campos)} /></Panel>
    </Pagina>
  );
}
