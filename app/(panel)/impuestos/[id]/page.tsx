import Link from "next/link";
import { BotonAccion, FormularioCampos } from "@/components/formulario";
import { Aviso, Datos, Insignia, Pagina, Panel } from "@/components/ui";
import { eliminar } from "@/lib/acciones/entidades";
import { aprobarLiquidacion, cambiarCertificado, pagarLiquidacion } from "@/lib/acciones/finanzas";
import { CAMPOS_PAGO_IMPUESTO } from "@/lib/campos-finanzas";
import { porId } from "@/lib/datos";
import { CERTIFICADOS, METODOS } from "@/lib/etiquetas";
import { fecha, numero, pesos } from "@/lib/formato";
import { obtenerPerfil, puede } from "@/lib/sesion";
import type { Liquidacion } from "@/lib/tipos";

export default async function LiquidacionPagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [l, perfil] = [await porId<Liquidacion>("v_liquidaciones", id), await obtenerPerfil()];
  const finanzas = puede(perfil, "finanzas");
  const tarifa = { porcentaje: `${numero(l.tarifa)} %`, por_mil: `${numero(l.tarifa)} por mil`, valor_unitario: `${pesos(l.tarifa)} por unidad` }[l.modo];
  return (
    <Pagina titulo={`${l.tipo}, ${l.periodo}`} detalle={<Insignia estado={l.estado} />} acciones={<>
      {finanzas && l.estado !== "pagada" && <Link href={`/impuestos/${id}/editar`} className="btn">Editar</Link>}
      {finanzas && l.estado === "calculada" && <BotonAccion accion={aprobarLiquidacion.bind(null, id)} clase="btn btn-primario">Ya tengo el recibo oficial</BotonAccion>}
      {puede(perfil, "admin") && <BotonAccion accion={eliminar.bind(null, "liquidaciones", id)} confirmar="¿Eliminar esta liquidación?" clase="btn btn-peligro">Eliminar</BotonAccion>}</>}>
      {l.vencida && <Aviso tono="rojo">El plazo venció el {fecha(l.fecha_limite)}. Revisa si hay sanciones o intereses.</Aviso>}
      {l.estado === "calculada" && <Aviso tono="azul">Es un cálculo propio. Solicita la liquidación oficial y compara el valor antes de pagar.</Aviso>}
      <Panel>
        <Datos items={[["Valor liquidado", <span key="v" className="cifra text-2xl font-bold">{pesos(l.valor)}</span>], ["Base", l.modo === "valor_unitario" ? `${numero(l.base)} unidades` : pesos(l.base)], ["Tarifa", tarifa],
          ["Sanciones o descuentos", pesos(l.ajuste)], ["Fecha límite", fecha(l.fecha_limite)], ["Valla o vehículo", l.valla ?? l.vehiculo ?? "General"], ...(l.notas ? [["Notas", l.notas] as [string, string]] : [])]} />
      </Panel>
      {finanzas && l.estado === "pendiente_pago" && <Panel titulo="Registrar pago"><FormularioCampos accion={pagarLiquidacion.bind(null, id)} campos={CAMPOS_PAGO_IMPUESTO} enviar="Registrar pago" /></Panel>}
      {l.estado === "pagada" && (
        <Panel titulo="Pago y certificado">
          <Datos items={[["Pagado el", fecha(l.fecha_pago)], ["Método", METODOS[l.metodo ?? "otro"]], ["Referencia", l.referencia], ["Certificado de pago", CERTIFICADOS[l.certificado]], ...(l.certificado === "por_solicitar" ? [["Solicitarlo el", fecha(l.certificado_fecha)] as [string, string]] : [])]} />
          {finanzas && <div className="mt-4">
            {l.certificado === "por_solicitar" && <BotonAccion accion={cambiarCertificado.bind(null, id, "solicitado")}>Ya lo solicité</BotonAccion>}
            {l.certificado === "solicitado" && <BotonAccion accion={cambiarCertificado.bind(null, id, "recibido")}>Ya lo recibí</BotonAccion>}</div>}
        </Panel>
      )}
    </Pagina>
  );
}
