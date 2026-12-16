import { redirect } from "next/navigation";
import { LiquidacionForm } from "@/components/liquidacion-form";
import { Pagina, Panel } from "@/components/ui";
import { guardarLiquidacion } from "@/lib/acciones/finanzas";
import { opciones, porId } from "@/lib/datos";
import { exigir } from "@/lib/sesion";
import type { Liquidacion } from "@/lib/tipos";
import { tiposImpuesto } from "@/lib/tipos-impuesto";

export default async function EditarLiquidacion({ params }: { params: Promise<{ id: string }> }) {
  await exigir("finanzas");
  const { id } = await params;
  const l = await porId<Liquidacion>("v_liquidaciones", id);
  if (l.estado === "pagada") redirect(`/impuestos/${id}`);
  const [tipos, vallas, vehiculos] = await Promise.all([tiposImpuesto(), opciones("vallas"), opciones("vehiculos")]);
  return (
    <Pagina titulo={`Editar ${l.tipo} ${l.periodo}`}>
      <Panel><LiquidacionForm accion={guardarLiquidacion.bind(null, id)} tipos={tipos} opciones={{ vallas, vehiculos }} inicial={l} /></Panel>
    </Pagina>
  );
}
