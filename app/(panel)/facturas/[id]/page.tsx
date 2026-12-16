import Link from "next/link";
import { FormularioCampos } from "@/components/formulario";
import { Pagos } from "@/components/pagos";
import { Aviso, Datos, Desplegable, Insignia, Pagina, Panel, Tabla } from "@/components/ui";
import { anularFactura, emitirFactura } from "@/lib/acciones/finanzas";
import { filas, porId } from "@/lib/datos";
import { fecha, numero, pesos } from "@/lib/formato";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Factura, FacturaItem, Pago } from "@/lib/tipos";

export default async function FacturaPagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await porId<Factura>("v_facturas", id);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  const [items, pagos] = await Promise.all([
    filas<FacturaItem>(db.from("factura_items").select("*").eq("factura_id", id).order("id")),
    filas<Pago>(db.from("pagos_clientes").select("*").eq("factura_id", id).order("fecha")),
  ]);
  const finanzas = puede(perfil, "finanzas");
  const programada = f.estado === "programada";
  return (
    <Pagina titulo={f.numero ? `Factura ${f.numero}` : "Factura por emitir"} detalle={<><Link className="enlace" href={`/clientes/${f.cliente_id}`}>{f.cliente}</Link> <Insignia estado={f.estado} /></>}
      acciones={f.numero && <a href={`/imprimir/factura/${id}`} target="_blank" className="btn">Imprimir o PDF</a>}>
      {f.estado === "vencida" && <Aviso tono="rojo">Lleva {f.dias_mora} {f.dias_mora === 1 ? "día" : "días"} de mora.</Aviso>}
      {f.estado === "anulada" && <Aviso tono="gris">Anulada. {f.motivo_anulacion}</Aviso>}
      {programada && (
        <Panel titulo="Emitir factura">
          <p className="mb-4 max-w-prose text-gris">Se emite el {fecha(f.fecha_emision)}. Escribe el número que te dio tu proveedor de facturación electrónica. Si lo dejas vacío, se usa un consecutivo interno.</p>
          {finanzas ? <FormularioCampos accion={emitirFactura.bind(null, id)} enviar="Emitir factura" campos={[
            { nombre: "numero", etiqueta: "Número de factura", tipo: "texto" }, { nombre: "fecha", etiqueta: "Fecha de emisión", tipo: "fecha", requerido: true, inicial: "hoy" }]} /> : <p>La emite contabilidad.</p>}
        </Panel>
      )}
      <Panel>
        <Datos items={[["Total", <span key="t" className="cifra text-2xl font-bold">{pesos(f.total)}</span>], ["Abonado", <span key="p" className="cifra text-2xl font-bold">{pesos(f.pagado)}</span>], ["Saldo", <span key="s" className="cifra text-2xl font-bold">{pesos(f.estado === "anulada" ? 0 : f.saldo)}</span>],
          ["Emisión", fecha(f.fecha_emision)], ["Vence", fecha(f.fecha_vencimiento)], ["Contrato", f.contrato_id ? <Link key="c" className="enlace" href={`/contratos/${f.contrato_id}`}>{f.contrato}</Link> : "Sin contrato"],
          ...(f.periodo_inicio ? [["Periodo", `${f.periodo_num}, del ${fecha(f.periodo_inicio)} al ${fecha(f.periodo_fin)}`] as [string, string]] : []), ...(f.notas ? [["Notas", f.notas] as [string, string]] : [])]} />
      </Panel>
      <Panel titulo="Detalle">
        <Tabla filas={items} vacio="" columnas={[{ titulo: "Descripción", celda: (i) => i.descripcion }, { titulo: "Cantidad", der: true, celda: (i) => numero(i.cantidad) }, { titulo: "Valor unitario", der: true, celda: (i) => pesos(i.valor_unitario) }, { titulo: "Total", der: true, celda: (i) => pesos(i.total) }]} />
        <p className="cifra mt-4 text-right text-gris">Subtotal {pesos(f.subtotal)}, IVA {numero(f.iva_pct)} % {pesos(f.iva)}</p>
      </Panel>
      {!programada && f.estado !== "anulada" && <Pagos tipo="cliente" id={id} pagos={pagos} saldo={f.saldo} puedeRegistrar={finanzas} esAdmin={puede(perfil, "admin")} />}
      {finanzas && f.estado !== "anulada" && f.pagado === 0 && (
        <Desplegable titulo="Anular factura" peligro>
          <Panel>
            {!programada && <p className="mb-4 max-w-prose">Si ya la reportaste a la DIAN, haz también la nota crédito con tu proveedor de facturación electrónica. Aquí solo cambia el registro interno.</p>}
            <FormularioCampos accion={anularFactura.bind(null, id)} enviar="Anular factura" campos={[
              { nombre: "motivo", etiqueta: "Motivo", tipo: "texto", requerido: true, ancho: true }, { nombre: "reprogramar", etiqueta: "Dejar una copia lista para emitir de nuevo", tipo: "casilla", ancho: true }]} />
          </Panel>
        </Desplegable>
      )}
    </Pagina>
  );
}
