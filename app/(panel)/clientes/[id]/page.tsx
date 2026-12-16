import Link from "next/link";
import { BotonAccion } from "@/components/formulario";
import { TablaContratos, TablaCotizaciones, TablaFacturas } from "@/components/listas";
import { Datos, Insignia, Pagina, Panel } from "@/components/ui";
import { eliminar } from "@/lib/acciones/entidades";
import { filas, porId } from "@/lib/datos";
import { CATEGORIAS } from "@/lib/etiquetas";
import { pesos } from "@/lib/formato";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { CarteraCliente, Contrato, Cotizacion, Factura, Tercero } from "@/lib/tipos";

export default async function Cliente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await porId<Tercero>("clientes", id);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  const [cotizaciones, contratos, facturas, [cartera]] = await Promise.all([
    filas<Cotizacion>(db.from("v_cotizaciones").select("*").eq("cliente_id", id).order("fecha", { ascending: false }).limit(50)),
    filas<Contrato>(db.from("v_contratos").select("*").eq("cliente_id", id).order("fecha_inicio", { ascending: false }).limit(50)),
    filas<Factura>(db.from("v_facturas").select("*").eq("cliente_id", id).order("fecha_emision", { ascending: false }).limit(100)),
    filas<CarteraCliente>(db.from("v_cartera_clientes").select("*").eq("cliente_id", id)),
  ]);
  return (
    <Pagina titulo={c.nombre} detalle={<>NIT o documento {c.documento} {!c.activo && <Insignia estado="inactivo" />}</>} acciones={<>
      {puede(perfil, "operacion") && <Link href={`/cotizaciones/nueva?cliente=${id}`} className="btn btn-primario">Nueva cotización</Link>}
      {puede(perfil, "operacion") && <Link href={`/contratos/nuevo?cliente=${id}`} className="btn">Nuevo contrato</Link>}
      <Link href={`/clientes/${id}/editar`} className="btn">Editar</Link>
      {puede(perfil, "admin") && <BotonAccion accion={eliminar.bind(null, "clientes", id)} confirmar="¿Eliminar este cliente?" clase="btn btn-peligro">Eliminar</BotonAccion>}
    </>}>
      <Panel titulo="Cartera">
        {cartera ? (
          <Datos items={[["Saldo por cobrar", <span key="s" className="cifra text-2xl font-bold">{pesos(cartera.saldo)}</span>],
            ["Vencido", <span key="v" className={`cifra text-2xl font-bold ${cartera.saldo - cartera.al_dia > 0 ? "text-rojo-tinta" : ""}`}>{pesos(cartera.saldo - cartera.al_dia)}</span>],
            ["Mora más antigua", cartera.dias_mora ? `${cartera.dias_mora} días` : "Sin mora"]]} />
        ) : <p className="text-gris">Este cliente no debe nada.</p>}
      </Panel>
      <Panel titulo="Datos de contacto">
        <Datos items={[["Contacto", c.contacto], ["Teléfono", c.telefono && <a key="t" className="enlace" href={`tel:${c.telefono}`}>{c.telefono}</a>], ["Correo", c.correo && <a key="c" className="enlace" href={`mailto:${c.correo}`}>{c.correo}</a>],
          ["Dirección", c.direccion], ["Ciudad", c.ciudad], ["Categoría", CATEGORIAS[c.categoria]], ...(c.notas ? [["Notas", c.notas] as [string, string]] : [])]} />
      </Panel>
      <Panel titulo="Facturas"><TablaFacturas sinTercero filas={facturas} vacio="Aún no tiene facturas." /></Panel>
      <Panel titulo="Contratos"><TablaContratos sinTercero filas={contratos} vacio="Aún no tiene contratos." /></Panel>
      <Panel titulo="Cotizaciones"><TablaCotizaciones sinTercero filas={cotizaciones} vacio="Aún no tiene cotizaciones." /></Panel>
    </Pagina>
  );
}
