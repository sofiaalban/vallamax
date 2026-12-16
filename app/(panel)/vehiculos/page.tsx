import Link from "next/link";
import { Insignia, Pagina, Panel, Tabla } from "@/components/ui";
import { todas } from "@/lib/datos";
import { diasEntre, fecha, hoy } from "@/lib/formato";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Vehiculo } from "@/lib/tipos";

export const metadata = { title: "Vehículos" };

function Vence({ dia }: { dia: string | null }) {
  if (!dia) return <span className="text-gris">Sin fecha</span>;
  const d = diasEntre(hoy(), dia);
  return <span>{fecha(dia)}{d <= 30 && <span className="mt-1 block"><Insignia tono={d < 0 ? "rojo" : "amarillo"} texto={d < 0 ? "Vencido" : d === 0 ? "Vence hoy" : `${d} ${d === 1 ? "día" : "días"}`} /></span>}</span>;
}

export default async function Vehiculos() {
  const db = await crearCliente();
  const [perfil, lista] = await Promise.all([obtenerPerfil(), todas<Vehiculo>(() => db.from("vehiculos").select("*").order("activo", { ascending: false }).order("placa"))]);
  return (
    <Pagina titulo="Vehículos" detalle="Documentos y vencimientos de la flota" acciones={puede(perfil, "operacion") && <Link href="/vehiculos/nuevo" className="btn btn-primario">Nuevo vehículo</Link>}>
      <Panel>
        <Tabla filas={lista} vacio="Registra el primer vehículo para recibir los avisos de SOAT, seguro, técnico-mecánica e impuestos." columnas={[
          { titulo: "Placa", celda: (v) => <Link className="enlace" href={`/vehiculos/${v.id}`}>{v.placa}</Link> },
          { titulo: "Vehículo", celda: (v) => <span>{v.marca} {v.modelo} {!v.activo && <Insignia estado="inactivo" />}</span> },
          { titulo: "SOAT", celda: (v) => <Vence dia={v.soat_vence} /> }, { titulo: "Seguro", celda: (v) => <Vence dia={v.seguro_vence} /> },
          { titulo: "Técnico-mecánica", celda: (v) => <Vence dia={v.tecnomecanica_vence} /> }, { titulo: "Impuesto", celda: (v) => <Vence dia={v.impuesto_vence} /> }]} />
      </Panel>
    </Pagina>
  );
}
