import Link from "next/link";
import { BotonAccion, FormularioCampos } from "@/components/formulario";
import { TablaCuentas } from "@/components/listas";
import { Datos, Desplegable, Insignia, Pagina, Panel, Tabla } from "@/components/ui";
import { eliminar } from "@/lib/acciones/entidades";
import { guardarCuentaBancaria } from "@/lib/acciones/finanzas";
import { filas, porId } from "@/lib/datos";
import { CATEGORIAS, METODOS } from "@/lib/etiquetas";
import { fecha, pesos } from "@/lib/formato";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { CuentaBancaria, CuentaPorPagar, Pago, Tercero } from "@/lib/tipos";

const CUENTAS = { ahorros: "Ahorros", corriente: "Corriente", billetera: "Billetera digital" };

export default async function Proveedor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await porId<Tercero>("proveedores", id);
  const [perfil, db] = [await obtenerPerfil(), await crearCliente()];
  const finanzas = puede(perfil, "finanzas");
  const [cuentas, obligaciones, pagos] = await Promise.all([
    filas<CuentaBancaria>(db.from("proveedor_cuentas").select("*").eq("proveedor_id", id).order("created_at")),
    filas<CuentaPorPagar>(db.from("v_cuentas_por_pagar").select("*").eq("proveedor_id", id).order("fecha_vencimiento", { ascending: false }).limit(100)),
    filas<Pago & { concepto: string }>(db.from("v_pagos_proveedores").select("*").eq("proveedor_id", id).order("fecha", { ascending: false }).limit(100)),
  ]);
  return (
    <Pagina titulo={p.nombre} detalle={<>NIT o documento {p.documento} {!p.activo && <Insignia estado="inactivo" />}</>} acciones={<>
      {finanzas && <Link href={`/cuentas-por-pagar/nuevo?proveedor_id=${id}`} className="btn btn-primario">Nueva cuenta por pagar</Link>}
      <Link href={`/proveedores/${id}/editar`} className="btn">Editar</Link>
      {puede(perfil, "admin") && <BotonAccion accion={eliminar.bind(null, "proveedores", id)} confirmar="¿Eliminar este proveedor?" clase="btn btn-peligro">Eliminar</BotonAccion>}
    </>}>
      <Panel titulo="Datos de contacto">
        <Datos items={[["Contacto", p.contacto], ["Teléfono", p.telefono], ["Correo", p.correo], ["Dirección", p.direccion], ["Ciudad", p.ciudad], ["Categoría", CATEGORIAS[p.categoria]], ...(p.notas ? [["Notas", p.notas] as [string, string]] : [])]} />
      </Panel>
      {finanzas && (
        <Panel titulo="Cuentas bancarias">
          <Tabla filas={cuentas} vacio="Sin cuentas registradas." columnas={[
            { titulo: "Banco", celda: (c) => c.banco }, { titulo: "Tipo", celda: (c) => CUENTAS[c.tipo_cuenta as keyof typeof CUENTAS] }, { titulo: "Número", celda: (c) => c.numero }, { titulo: "Titular", celda: (c) => c.titular },
            { titulo: "Opciones", der: true, celda: (c) => puede(perfil, "admin") && <BotonAccion accion={eliminar.bind(null, "proveedor_cuentas", c.id)} confirmar="¿Eliminar la cuenta?" clase="btn btn-corto">Eliminar</BotonAccion> }]} />
          <div className="mt-4"><Desplegable titulo="Agregar cuenta"><FormularioCampos limpiar accion={guardarCuentaBancaria.bind(null, id)} enviar="Agregar cuenta" campos={[
            { nombre: "banco", etiqueta: "Banco", tipo: "texto", requerido: true }, { nombre: "tipo_cuenta", etiqueta: "Tipo", tipo: "seleccion", opciones: CUENTAS },
            { nombre: "numero", etiqueta: "Número", tipo: "texto", requerido: true }, { nombre: "titular", etiqueta: "Titular", tipo: "texto" }]} /></Desplegable></div>
        </Panel>
      )}
      <Panel titulo="Cuentas por pagar"><TablaCuentas sinTercero filas={obligaciones} vacio="No hay obligaciones con este proveedor." /></Panel>
      <Panel titulo="Pagos realizados">
        <Tabla filas={pagos} vacio="Aún no hay pagos." columnas={[{ titulo: "Fecha", celda: (x) => fecha(x.fecha) }, { titulo: "Concepto", celda: (x) => x.concepto }, { titulo: "Método", celda: (x) => METODOS[x.metodo] }, { titulo: "Referencia", celda: (x) => x.referencia }, { titulo: "Valor", der: true, celda: (x) => pesos(x.valor) }]} />
      </Panel>
    </Pagina>
  );
}
