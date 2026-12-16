import { Detalle, Membrete, TotalesDocumento } from "@/components/documento";
import { filas, obtenerConfiguracion, porId } from "@/lib/datos";
import { fechaLarga, numero } from "@/lib/formato";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Cotizacion, CotizacionItem, Tercero } from "@/lib/tipos";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return { title: `Cotización ${(await porId<Cotizacion>("v_cotizaciones", (await params).id)).numero}` }; // becomes the PDF's file name
}

export default async function ImprimirCotizacion({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await porId<Cotizacion>("v_cotizaciones", id);
  const db = await crearCliente();
  const [empresa, cliente, items] = await Promise.all([obtenerConfiguracion(), porId<Tercero>("clientes", c.cliente_id), filas<CotizacionItem>(db.from("cotizacion_items").select("*").eq("cotizacion_id", id).order("orden"))]);
  return (
    <>
      <Membrete empresa={empresa} titulo="Cotización" numero={c.numero}>{fechaLarga(c.fecha)}<br />Válida hasta el {fechaLarga(c.valida_hasta)}</Membrete>
      <p><strong>{cliente.nombre}</strong><br />NIT o documento {cliente.documento}{cliente.contacto && <><br />Atención: {cliente.contacto}</>}</p>
      <Detalle lineas={items.map((i) => ({ id: i.id, descripcion: i.descripcion, valor: i.valor_unitario, total: i.total, cantidad: i.tipo === "valla" ? `${i.meses} ${i.meses === 1 ? "mes" : "meses"}` : `${numero(i.cantidad)}${i.tipo === "impresion_lona" ? " m²" : ""}` }))} />
      <TotalesDocumento subtotal={c.subtotal} ivaPct={c.iva_pct} iva={c.iva} total={c.total} />
      {c.condiciones && <section className="no-cortar mt-8"><h2 className="mb-1 text-lg">Condiciones</h2><p className="whitespace-pre-line">{c.condiciones}</p></section>}
    </>
  );
}
