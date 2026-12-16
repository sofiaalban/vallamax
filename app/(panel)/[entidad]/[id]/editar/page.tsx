import { notFound } from "next/navigation";
import { FormularioCampos } from "@/components/formulario";
import { Pagina, Panel } from "@/components/ui";
import { guardarEntidad } from "@/lib/acciones/entidades";
import { porId } from "@/lib/datos";
import { ENTIDADES, esEntidad } from "@/lib/entidades";
import { opcionesDe } from "@/lib/opciones";
import { exigir } from "@/lib/sesion";

export default async function Editar({ params }: { params: Promise<{ entidad: string; id: string }> }) {
  const { entidad, id } = await params;
  if (!esEntidad(entidad)) notFound();
  const e = ENTIDADES[entidad];
  await exigir(e.permiso);
  const fila = await porId<Record<string, unknown>>(e.tabla, id);
  return (
    <Pagina titulo={`Editar ${e.singular} ${String(fila[e.titulo])}`}>
      <Panel><FormularioCampos accion={guardarEntidad.bind(null, entidad, id)} campos={e.campos} valores={fila} opciones={await opcionesDe(e.campos)} /></Panel>
    </Pagina>
  );
}
