import { LiquidacionForm } from "@/components/liquidacion-form";
import { Pagina, Panel } from "@/components/ui";
import { guardarLiquidacion } from "@/lib/acciones/finanzas";
import { opciones } from "@/lib/datos";
import { exigir } from "@/lib/sesion";
import { tiposImpuesto } from "@/lib/tipos-impuesto";

export const metadata = { title: "Nueva liquidación" };
export default async function NuevaLiquidacion() {
  await exigir("finanzas");
  const [tipos, vallas, vehiculos] = await Promise.all([tiposImpuesto(), opciones("vallas"), opciones("vehiculos")]);
  return (
    <Pagina titulo="Nueva liquidación de impuesto" detalle="La tarifa viene de Configuración y puedes ajustarla aquí">
      <Panel><LiquidacionForm accion={guardarLiquidacion.bind(null, null)} tipos={tipos} opciones={{ vallas, vehiculos }} /></Panel>
    </Pagina>
  );
}
