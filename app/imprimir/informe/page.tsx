import { Membrete } from "@/components/documento";
import { TablaInforme } from "@/components/tabla-informe";
import { type Busqueda, obtenerConfiguracion } from "@/lib/datos";
import { fechaLarga, hoy } from "@/lib/formato";
import { generarInforme, leerFiltros, usaFiltro } from "@/lib/informes";

export const metadata = { title: "Informe" };

export default async function ImprimirInforme({ searchParams }: { searchParams: Busqueda }) {
  const f = leerFiltros(await searchParams);
  const [empresa, informe] = await Promise.all([obtenerConfiguracion(), generarInforme(f)]);
  return (
    <>
      <Membrete empresa={empresa} titulo={informe.titulo}>{usaFiltro(f.tipo, "fechas") && <>Del {fechaLarga(f.desde)} al {fechaLarga(f.hasta)}<br /></>}Generado el {fechaLarga(hoy())}</Membrete>
      <TablaInforme informe={informe} />
    </>
  );
}
