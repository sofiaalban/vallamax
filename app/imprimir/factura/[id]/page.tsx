import { notFound } from "next/navigation";
import { Detalle, Membrete, TotalesDocumento } from "@/components/documento";
import { filas, obtenerConfiguracion, porId } from "@/lib/datos";
import { fechaLarga, numero, pesos } from "@/lib/formato";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Factura, FacturaItem, Tercero } from "@/lib/tipos";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return { title: `Factura ${(await porId<Factura>("v_facturas", (await params).id)).numero ?? ""}` };
}

export default async function ImprimirFactura({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await porId<Factura>("v_facturas", id);
  if (!f.numero) notFound(); // not issued yet
  const db = await crearCliente();
  const [empresa, cliente, items] = await Promise.all([obtenerConfiguracion(), porId<Tercero>("clientes", f.cliente_id), filas<FacturaItem>(db.from("factura_items").select("*").eq("factura_id", id).order("id"))]);
  return (
    <>
      <Membrete empresa={empresa} titulo={f.estado === "anulada" ? "Factura ANULADA" : "Factura"} numero={f.numero}>Emitida el {fechaLarga(f.fecha_emision)}<br />Vence el {fechaLarga(f.fecha_vencimiento)}</Membrete>
      <p><strong>{cliente.nombre}</strong><br />NIT o documento {cliente.documento}<br />{[cliente.direccion, cliente.ciudad].filter(Boolean).join(", ")}</p>
      {f.periodo_inicio && f.periodo_fin && <p className="mt-3">Contrato {f.contrato}, periodo del {fechaLarga(f.periodo_inicio)} al {fechaLarga(f.periodo_fin)}</p>}
      <Detalle lineas={items.map((i) => ({ id: i.id, descripcion: i.descripcion, cantidad: numero(i.cantidad), valor: i.valor_unitario, total: i.total }))} />
      <TotalesDocumento subtotal={f.subtotal} ivaPct={f.iva_pct} iva={f.iva} total={f.total}>
        {f.pagado > 0 && <><dt className="text-left">Abonado</dt><dd>{pesos(f.pagado)}</dd><dt className="text-left font-bold">Saldo</dt><dd className="font-bold">{pesos(f.saldo)}</dd></>}
      </TotalesDocumento>
      <p className="mt-10 text-sm text-gris">Copia interna para control de cobro. No reemplaza la factura electrónica validada por la DIAN.</p>
    </>
  );
}
