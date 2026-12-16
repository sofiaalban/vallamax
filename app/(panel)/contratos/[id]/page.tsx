import Link from "next/link";
import { FormularioCampos } from "@/components/formulario";
import { TablaAlquileres, TablaFacturas } from "@/components/listas";
import { Aviso, Datos, Desplegable, Insignia, Pagina, Panel } from "@/components/ui";
import { cancelarContrato, editarContrato } from "@/lib/acciones/comercial";
import { filas, porId } from "@/lib/datos";
import { PERIODICIDADES } from "@/lib/etiquetas";
import { fecha, pesos } from "@/lib/formato";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Alquiler, Contrato, Factura } from "@/lib/tipos";

export default async function ContratoPagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await porId<Contrato>("v_contratos", id);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  const [alquileres, facturas] = await Promise.all([
    filas<Alquiler>(db.from("v_alquileres").select("*").eq("contrato_id", id).order("codigo")),
    filas<Factura>(db.from("v_facturas").select("*").eq("contrato_id", id).order("periodo_num").order("created_at")),
  ]);
  return (
    <Pagina titulo={`Contrato ${c.numero}`} detalle={<><Link className="enlace" href={`/clientes/${c.cliente_id}`}>{c.cliente}</Link> <Insignia estado={c.estado} /></>}
      acciones={<a href={`/imprimir/contrato/${id}`} target="_blank" className="btn btn-primario">Imprimir o PDF</a>}>
      {c.estado === "cancelado" && <Aviso tono="rojo">Cancelado desde el {fecha(c.cancelado_en)}. Motivo: {c.motivo_cancelacion}</Aviso>}
      {c.estado === "por_vencer" && <Aviso>Termina en {c.dias_para_vencer} días. Para renovar, crea un contrato nuevo que empiece al día siguiente.</Aviso>}
      <Panel>
        <Datos items={[["Plazo", `${c.meses} ${c.meses === 1 ? "mes" : "meses"}, del ${fecha(c.fecha_inicio)} al ${fecha(c.fecha_fin)}`], ["Cobro", `${PERIODICIDADES[c.periodicidad]}, anticipado`], ["Valor total con IVA", <strong key="v" className="cifra">{pesos(c.valor_total)}</strong>],
          ["Firmado", c.firmado_en ? fecha(c.firmado_en) : "Pendiente de firma"], ["Cotización", c.cotizacion_id ? <Link key="q" className="enlace" href={`/cotizaciones/${c.cotizacion_id}`}>{c.cotizacion}</Link> : "Sin cotización"]]} />
      </Panel>
      <Panel titulo="Vallas"><TablaAlquileres filas={alquileres} vacio="" /></Panel>
      <Panel titulo="Facturas por periodo"><TablaFacturas sinTercero filas={facturas} vacio="" /></Panel>
      {puede(perfil, "operacion") && c.estado !== "cancelado" && (
        <Panel titulo="Firma y cláusulas">
          <FormularioCampos accion={editarContrato.bind(null, id)} valores={c} enviar="Guardar contrato" campos={[
            { nombre: "firmado_en", etiqueta: "Fecha de firma", tipo: "fecha" }, { nombre: "condiciones", etiqueta: "Cláusulas", tipo: "area", ancho: true }]} />
        </Panel>
      )}
      {puede(perfil, "admin") && c.estado !== "cancelado" && c.estado !== "finalizado" && (
        <Desplegable titulo="Cancelar contrato" peligro>
          <Panel>
            <p className="mb-4">Las vallas quedan libres desde el día siguiente y se anulan las facturas sin emitir. Las que ya emitiste no cambian. Esto no se puede deshacer.</p>
            <FormularioCampos accion={cancelarContrato.bind(null, id)} enviar="Cancelar contrato" campos={[
              { nombre: "fecha", etiqueta: "Último día de uso", tipo: "fecha", requerido: true, inicial: "hoy" }, { nombre: "motivo", etiqueta: "Motivo", tipo: "texto", requerido: true }]} />
          </Panel>
        </Desplegable>
      )}
    </Pagina>
  );
}
