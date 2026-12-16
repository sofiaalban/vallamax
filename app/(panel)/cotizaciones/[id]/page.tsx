import Link from "next/link";
import { BotonAccion, FormularioCampos } from "@/components/formulario";
import { Aviso, Datos, Insignia, Pagina, Panel, Tabla } from "@/components/ui";
import { cambiarEstadoCotizacion, convertirEnContrato, convertirEnFactura } from "@/lib/acciones/comercial";
import { filas, porId } from "@/lib/datos";
import { MODALIDADES, PERIODICIDADES, TIPOS_ITEM } from "@/lib/etiquetas";
import { fecha, numero, pesos } from "@/lib/formato";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Cotizacion, CotizacionItem } from "@/lib/tipos";

export default async function CotizacionPagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await porId<Cotizacion>("v_cotizaciones", id);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  const items = await filas<CotizacionItem>(db.from("cotizacion_items").select("*").eq("cotizacion_id", id).order("orden"));
  const opera = puede(perfil, "operacion");
  const convertida = Boolean(c.contrato_id || c.factura_id);
  const tieneVallas = items.some((i) => i.tipo === "valla");
  const pasar = (estado: string) => cambiarEstadoCotizacion.bind(null, id, estado);
  return (
    <Pagina titulo={c.numero} detalle={<><Link className="enlace" href={`/clientes/${c.cliente_id}`}>{c.cliente}</Link> <Insignia estado={c.estado} /></>} acciones={<>
      <a href={`/imprimir/cotizacion/${id}`} target="_blank" className="btn">Imprimir o PDF</a>
      {opera && !convertida && <>
        {c.estado_base === "borrador" && <Link href={`/cotizaciones/${id}/editar`} className="btn">Editar</Link>}
        {c.estado === "borrador" && <BotonAccion accion={pasar("enviada")} clase="btn btn-primario">Marcar como enviada</BotonAccion>}
        {c.estado === "enviada" && <BotonAccion accion={pasar("aprobada")} clase="btn btn-primario">El cliente aprobó</BotonAccion>}
        {c.estado === "enviada" && <BotonAccion accion={pasar("rechazada")}>El cliente rechazó</BotonAccion>}
        {c.estado_base !== "borrador" && <BotonAccion accion={pasar("borrador")}>Volver a borrador</BotonAccion>}
      </>}
    </>}>
      {c.estado === "vencida" && <Aviso>Esta cotización venció el {fecha(c.valida_hasta)}. {c.estado_base === "borrador" ? "Edítala" : "Vuélvela a borrador"} para ampliar la vigencia.</Aviso>}
      {convertida && <Aviso tono="verde">Ya se convirtió en {c.contrato_id ? <Link className="font-semibold underline" href={`/contratos/${c.contrato_id}`}>contrato {c.contrato}</Link> : <Link className="font-semibold underline" href={`/facturas/${c.factura_id}`}>factura</Link>}.</Aviso>}
      {opera && c.estado === "aprobada" && !convertida && (
        <Panel titulo={tieneVallas ? "Convertir en contrato" : "Convertir en factura"}>
          {tieneVallas ? (
            <>
              <p className="mb-4 text-gris">Se reservan las vallas y se programa una factura por cada periodo, con pago anticipado.</p>
              <FormularioCampos accion={convertirEnContrato.bind(null, id)} enviar="Crear contrato" campos={[
                { nombre: "fecha_inicio", etiqueta: "Inicio del alquiler", tipo: "fecha", requerido: true, inicial: "hoy" },
                { nombre: "periodicidad", etiqueta: "Se cobra cada", tipo: "seleccion", opciones: PERIODICIDADES, inicial: "mensual" }]} />
            </>
          ) : <BotonAccion accion={convertirEnFactura.bind(null, id)} clase="btn btn-primario">Crear factura</BotonAccion>}
        </Panel>
      )}
      <Panel>
        <Datos items={[["Fecha", fecha(c.fecha)], ["Válida hasta", fecha(c.valida_hasta)], ["Qué incluye", MODALIDADES[c.modalidad]]]} />
      </Panel>
      <Panel titulo="Detalle">
        <Tabla filas={items} vacio="" columnas={[{ titulo: "Descripción", celda: (i) => i.descripcion }, { titulo: "Tipo", celda: (i) => TIPOS_ITEM[i.tipo] },
          { titulo: "Cantidad", der: true, celda: (i) => (i.tipo === "valla" ? `${i.meses} ${i.meses === 1 ? "mes" : "meses"}` : `${numero(i.cantidad)}${i.tipo === "impresion_lona" ? " m²" : ""}`) },
          { titulo: "Valor unitario", der: true, celda: (i) => pesos(i.valor_unitario) }, { titulo: "Total", der: true, celda: (i) => pesos(i.total) }]} />
        <p className="cifra mt-4 text-right text-gris">Subtotal {pesos(c.subtotal)}, IVA {numero(c.iva_pct)} % {pesos(c.iva)}</p>
        <p className="cifra text-right text-2xl font-bold">{pesos(c.total)}</p>
      </Panel>
      {c.condiciones && <Panel titulo="Condiciones"><p className="max-w-prose whitespace-pre-line">{c.condiciones}</p></Panel>}
    </Pagina>
  );
}
