import Link from "next/link";
import { BotonAccion } from "@/components/formulario";
import { TablaCuentas } from "@/components/listas";
import { Datos, Pagina, Panel } from "@/components/ui";
import { eliminar } from "@/lib/acciones/entidades";
import { filas, porId } from "@/lib/datos";
import { cercania, fecha } from "@/lib/formato";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { CuentaPorPagar, Vehiculo } from "@/lib/tipos";

const vence = (d: string | null) => (d ? `${fecha(d)} (${cercania(d)})` : "");

export default async function VehiculoPagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await porId<Vehiculo>("vehiculos", id);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  const gastos = await filas<CuentaPorPagar>(db.from("v_cuentas_por_pagar").select("*").eq("vehiculo_id", id).order("fecha", { ascending: false }).limit(50));
  return (
    <Pagina titulo={v.placa} detalle={`${v.marca} ${v.modelo}`.trim() || "Vehículo"} acciones={<>
      {puede(perfil, "operacion") && <Link href={`/vehiculos/${id}/editar`} className="btn btn-primario">Editar o renovar fechas</Link>}
      {puede(perfil, "admin") && <BotonAccion accion={eliminar.bind(null, "vehiculos", id)} confirmar="¿Eliminar este vehículo?" clase="btn btn-peligro">Eliminar</BotonAccion>}</>}>
      <Panel titulo="Vencimientos">
        <Datos items={[["SOAT", vence(v.soat_vence)], [v.seguro_tipo === "terceros" ? "Seguro a terceros" : "Seguro todo riesgo", vence(v.seguro_vence)], ["Técnico-mecánica", vence(v.tecnomecanica_vence)], ["Impuesto municipal", vence(v.impuesto_vence)], ["En operación", v.activo ? "Sí" : "No, sin recordatorios"], ["Notas", v.notas]]} />
      </Panel>
      <Panel titulo="Gastos asociados"><TablaCuentas filas={gastos} vacio="No hay cuentas por pagar asociadas a este vehículo." /></Panel>
    </Pagina>
  );
}
