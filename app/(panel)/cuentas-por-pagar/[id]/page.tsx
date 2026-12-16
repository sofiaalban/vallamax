import Link from "next/link";
import { BotonAccion } from "@/components/formulario";
import { Pagos } from "@/components/pagos";
import { Aviso, Datos, Insignia, Pagina, Panel } from "@/components/ui";
import { eliminar } from "@/lib/acciones/entidades";
import { filas, porId } from "@/lib/datos";
import { fecha, pesos } from "@/lib/formato";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { CuentaPorPagar, Pago } from "@/lib/tipos";

export default async function CuentaPagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await porId<CuentaPorPagar>("v_cuentas_por_pagar", id);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  const pagos = await filas<Pago>(db.from("pagos_proveedores").select("*").eq("cuenta_id", id).order("fecha"));
  const [finanzas, admin] = [puede(perfil, "finanzas"), puede(perfil, "admin")];
  return (
    <Pagina titulo={c.concepto} detalle={<><Link className="enlace" href={`/proveedores/${c.proveedor_id}`}>{c.proveedor}</Link> <Insignia estado={c.estado} /></>} acciones={<>
      {finanzas && <Link href={`/cuentas-por-pagar/${id}/editar`} className="btn">Editar</Link>}
      {admin && <BotonAccion accion={eliminar.bind(null, "cuentas_por_pagar", id)} confirmar="¿Eliminar esta obligación?" clase="btn btn-peligro">Eliminar</BotonAccion>}</>}>
      {c.estado === "vencida" && <Aviso tono="rojo">Venció hace {c.dias_mora} {c.dias_mora === 1 ? "día" : "días"}.</Aviso>}
      <Panel><Datos items={[["Total", <span key="t" className="cifra text-2xl font-bold">{pesos(c.total)}</span>], ["Pagado", <span key="p" className="cifra text-2xl font-bold">{pesos(c.pagado)}</span>], ["Saldo", <span key="s" className="cifra text-2xl font-bold">{pesos(c.saldo)}</span>],
        ["Factura del proveedor", c.numero_factura], ["Fecha", fecha(c.fecha)], ["Vence", fecha(c.fecha_vencimiento)], ...(c.notas ? [["Notas", c.notas] as [string, string]] : [])]} /></Panel>
      <Pagos tipo="proveedor" id={id} pagos={pagos} saldo={c.saldo} puedeRegistrar={finanzas} esAdmin={admin} />
    </Pagina>
  );
}
