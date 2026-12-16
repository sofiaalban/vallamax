import { Membrete } from "@/components/documento";
import { filas, obtenerConfiguracion, porId } from "@/lib/datos";
import { PERIODICIDADES } from "@/lib/etiquetas";
import { fecha, fechaLarga, numero, pesos } from "@/lib/formato";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Contrato, Factura, Tercero, Valla } from "@/lib/tipos";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return { title: `Contrato ${(await porId<Contrato>("v_contratos", (await params).id)).numero}` };
}

export default async function ImprimirContrato({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await porId<Contrato>("v_contratos", id);
  const db = await crearCliente();
  const [empresa, cliente, alquileres, facturas] = await Promise.all([obtenerConfiguracion(), porId<Tercero>("clientes", c.cliente_id),
    filas<{ id: string; valla_id: string; fecha_inicio: string; fecha_fin: string; canon_mensual: number }>(db.from("alquileres").select("*").eq("contrato_id", id).order("id")),
    filas<Factura>(db.from("v_facturas").select("*").eq("contrato_id", id).neq("estado", "anulada").order("periodo_num"))]);
  const vallas = new Map((await filas<Valla>(db.from("v_vallas").select("*").in("id", alquileres.map((a) => a.valla_id)))).map((v) => [v.id, v]));
  return (
    <>
      <Membrete empresa={empresa} titulo="Contrato de alquiler de vallas" numero={c.numero}>{c.firmado_en ? `Firmado el ${fechaLarga(c.firmado_en)}` : c.cancelado_en ? "Cancelado" : ""}</Membrete>
      <p className="max-w-prose leading-relaxed">
        Entre <strong>{empresa.razon_social}</strong>{empresa.nit && `, NIT ${empresa.nit}`}{empresa.representante && `, representada por ${empresa.representante}`}, en adelante EL ARRENDADOR, y <strong>{cliente.nombre}</strong>, identificado con NIT o documento {cliente.documento}{cliente.contacto && `, representado por ${cliente.contacto}`}, en adelante EL ARRENDATARIO, se celebra el presente contrato por un plazo de {c.meses} {c.meses === 1 ? "mes" : "meses"}, del {fechaLarga(c.fecha_inicio)} al {fechaLarga(c.fecha_fin)}.
      </p>
      <h2 className="mt-6 text-lg">Vallas</h2>
      <table className="tabla mt-2 text-sm"><thead><tr><th>Valla</th><th>Ubicación</th><th>Medidas</th><th>Periodo</th><th className="der">Canon mensual</th></tr></thead>
        <tbody>{alquileres.map((a) => { const v = vallas.get(a.valla_id); return <tr key={a.id}><td>{v?.codigo}</td><td>{v?.nombre}{v?.ubicacion && `, ${v.ubicacion}`}</td><td className="whitespace-nowrap">{v && `${numero(v.ancho_m)} x ${numero(v.alto_m)} m`}</td><td>{fecha(a.fecha_inicio)} a {fecha(a.fecha_fin)}</td><td className="der">{pesos(a.canon_mensual)}</td></tr>; })}</tbody></table>
      <h2 className="mt-6 text-lg">Facturación: {PERIODICIDADES[c.periodicidad].toLowerCase()}, con pago anticipado</h2>
      <table className="tabla mt-2 text-sm"><thead><tr><th>Cuota</th><th>Periodo</th><th>Fecha de pago</th><th className="der">Valor con IVA</th></tr></thead>
        <tbody>{facturas.map((f) => <tr key={f.id}><td>{f.periodo_num}</td><td>{fecha(f.periodo_inicio)} a {fecha(f.periodo_fin)}</td><td>{fecha(f.fecha_vencimiento)}</td><td className="der">{pesos(f.total)}</td></tr>)}</tbody>
        <tfoot><tr className="font-bold"><td colSpan={3}>Valor total del contrato</td><td className="der">{pesos(c.valor_total)}</td></tr></tfoot></table>
      <div className="mt-8 leading-relaxed whitespace-pre-line">{c.condiciones}</div>
      <div className="no-cortar mt-20 grid grid-cols-2 gap-12">
        {[["EL ARRENDADOR", empresa.representante || empresa.razon_social, empresa.nit], ["EL ARRENDATARIO", cliente.contacto || cliente.nombre, cliente.documento]].map(([rol, nombre, doc]) => (
          <div key={rol} className="border-t border-asfalto pt-2"><p className="font-bold">{rol}</p><p>{nombre}</p>{doc && <p className="text-sm">NIT o documento {doc}</p>}</div>))}
      </div>
    </>
  );
}
