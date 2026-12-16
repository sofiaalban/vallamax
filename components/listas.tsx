import Link from "next/link";
import { PERIODICIDADES } from "@/lib/etiquetas";
import { fecha, pesos } from "@/lib/formato";
import type { Alquiler, Contrato, Cotizacion, CuentaPorPagar, Factura, Liquidacion } from "@/lib/tipos";
import { type ColumnaTabla, Insignia, Tabla } from "./ui";

// The same tables appear in their own module and inside the customer, supplier and billboard pages.
interface Props<T> { filas: T[]; vacio: string; sinTercero?: boolean }
const quitar = <T,>(cols: (ColumnaTabla<T> | false | undefined)[]) => cols.filter(Boolean) as ColumnaTabla<T>[];
const mora = (d: number) => (d > 0 ? <span className="block text-sm text-rojo-tinta">{d} {d === 1 ? "día" : "días"} de mora</span> : null);

export const TablaFacturas = ({ filas, vacio, sinTercero }: Props<Factura>) => (
  <Tabla filas={filas} vacio={vacio} columnas={quitar<Factura>([
    { titulo: "Factura", celda: (f) => <Link href={`/facturas/${f.id}`} className="enlace">{f.numero ?? (f.periodo_num ? `Periodo ${f.periodo_num}` : "Sin número")}</Link> },
    !sinTercero && { titulo: "Cliente", celda: (f) => f.cliente },
    { titulo: "Emisión", celda: (f) => fecha(f.fecha_emision) },
    { titulo: "Vence", celda: (f) => <span>{fecha(f.fecha_vencimiento)}{mora(f.dias_mora)}</span> },
    { titulo: "Estado", celda: (f) => <Insignia estado={f.estado} /> },
    { titulo: "Total", der: true, celda: (f) => pesos(f.total) },
    { titulo: "Saldo", der: true, celda: (f) => (f.estado === "anulada" ? "" : <strong>{pesos(f.saldo)}</strong>) },
  ])} />
);

export const TablaCotizaciones = ({ filas, vacio, sinTercero }: Props<Cotizacion>) => (
  <Tabla filas={filas} vacio={vacio} columnas={quitar<Cotizacion>([
    { titulo: "Cotización", celda: (f) => <Link href={`/cotizaciones/${f.id}`} className="enlace">{f.numero}</Link> },
    !sinTercero && { titulo: "Cliente", celda: (f) => f.cliente },
    { titulo: "Fecha", celda: (f) => fecha(f.fecha) },
    { titulo: "Válida hasta", celda: (f) => fecha(f.valida_hasta) },
    { titulo: "Estado", celda: (f) => <Insignia estado={f.estado} /> },
    { titulo: "Total", der: true, celda: (f) => pesos(f.total) },
  ])} />
);

export const TablaContratos = ({ filas, vacio, sinTercero }: Props<Contrato>) => (
  <Tabla filas={filas} vacio={vacio} columnas={quitar<Contrato>([
    { titulo: "Contrato", celda: (f) => <Link href={`/contratos/${f.id}`} className="enlace">{f.numero}</Link> },
    !sinTercero && { titulo: "Cliente", celda: (f) => f.cliente },
    { titulo: "Vallas", celda: (f) => f.vallas },
    { titulo: "Inicio", celda: (f) => fecha(f.fecha_inicio) },
    { titulo: "Fin", celda: (f) => <span>{fecha(f.fecha_fin)}{f.estado === "por_vencer" && <span className="block text-sm text-amarillo-tinta">en {f.dias_para_vencer} días</span>}</span> },
    { titulo: "Estado", celda: (f) => <Insignia estado={f.estado} /> },
    { titulo: "Valor con IVA", der: true, celda: (f) => pesos(f.valor_total) },
  ])} />
);

export const TablaAlquileres = ({ filas, vacio }: Props<Alquiler>) => (
  <Tabla filas={filas} vacio={vacio} columnas={[
    { titulo: "Valla", celda: (f) => <Link href={`/vallas/${f.valla_id}`} className="enlace">{f.codigo}</Link> },
    { titulo: "Cliente", celda: (f) => <Link href={`/clientes/${f.cliente_id}`}>{f.cliente}</Link> },
    { titulo: "Contrato", celda: (f) => <Link href={`/contratos/${f.contrato_id}`} className="enlace">{f.contrato}</Link> },
    { titulo: "Desde", celda: (f) => fecha(f.fecha_inicio) },
    { titulo: "Hasta", celda: (f) => fecha(f.fecha_fin) },
    { titulo: "Cobro", celda: (f) => PERIODICIDADES[f.periodicidad] },
    { titulo: "Estado", celda: (f) => <Insignia estado={f.estado} /> },
    { titulo: "Canon mensual", der: true, celda: (f) => pesos(f.canon_mensual) },
  ]} />
);

export const TablaCuentas = ({ filas, vacio, sinTercero }: Props<CuentaPorPagar>) => (
  <Tabla filas={filas} vacio={vacio} columnas={quitar<CuentaPorPagar>([
    { titulo: "Concepto", celda: (f) => <Link href={`/cuentas-por-pagar/${f.id}`} className="enlace">{f.concepto}</Link> },
    !sinTercero && { titulo: "Proveedor", celda: (f) => f.proveedor },
    { titulo: "Factura", celda: (f) => f.numero_factura },
    { titulo: "Vence", celda: (f) => <span>{fecha(f.fecha_vencimiento)}{mora(f.dias_mora)}</span> },
    { titulo: "Estado", celda: (f) => <Insignia estado={f.estado} /> },
    { titulo: "Total", der: true, celda: (f) => pesos(f.total) },
    { titulo: "Saldo", der: true, celda: (f) => <strong>{pesos(f.saldo)}</strong> },
  ])} />
);

export const TablaLiquidaciones = ({ filas, vacio }: Props<Liquidacion>) => (
  <Tabla filas={filas} vacio={vacio} columnas={[
    { titulo: "Impuesto", celda: (f) => <Link href={`/impuestos/${f.id}`} className="enlace">{f.tipo}</Link> },
    { titulo: "Periodo", celda: (f) => f.periodo },
    { titulo: "Valla o vehículo", celda: (f) => f.valla ?? f.vehiculo },
    { titulo: "Fecha límite", celda: (f) => <span>{fecha(f.fecha_limite)}{f.vencida && <span className="block text-sm text-rojo-tinta">Plazo vencido</span>}</span> },
    { titulo: "Estado", celda: (f) => <Insignia estado={f.estado} /> },
    { titulo: "Valor", der: true, celda: (f) => <strong>{pesos(f.valor)}</strong> },
  ]} />
);
