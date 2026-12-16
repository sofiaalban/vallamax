import { eliminar } from "@/lib/acciones/entidades";
import { registrarPago } from "@/lib/acciones/finanzas";
import { CAMPOS_PAGO } from "@/lib/campos-finanzas";
import { METODOS } from "@/lib/etiquetas";
import { fecha, pesos } from "@/lib/formato";
import type { Pago } from "@/lib/tipos";
import { BotonAccion, FormularioCampos } from "./formulario";
import { Panel, Tabla } from "./ui";

/** Payments of an invoice or of a supplier bill: the list and, while there is a balance, the form. */
export function Pagos({ tipo, id, pagos, saldo, puedeRegistrar, esAdmin }: { tipo: "cliente" | "proveedor"; id: string; pagos: Pago[]; saldo: number; puedeRegistrar: boolean; esAdmin: boolean }) {
  const cliente = tipo === "cliente";
  return (
    <Panel titulo={cliente ? "Abonos recibidos" : "Pagos hechos"}>
      <Tabla filas={pagos} vacio={cliente ? "Aún no hay abonos." : "Aún no hay pagos."} columnas={[
        { titulo: "Fecha", celda: (p) => fecha(p.fecha) }, { titulo: "Método", celda: (p) => METODOS[p.metodo] }, { titulo: "Referencia", celda: (p) => p.referencia },
        { titulo: "Nota", celda: (p) => p.nota }, { titulo: "Valor", der: true, celda: (p) => <strong>{pesos(p.valor)}</strong> },
        ...(esAdmin ? [{ titulo: "Opciones", der: true, celda: (p: Pago) => <BotonAccion accion={eliminar.bind(null, cliente ? "pagos_clientes" : "pagos_proveedores", p.id)} confirmar="¿Eliminar? El saldo vuelve a subir." clase="btn btn-corto">Eliminar</BotonAccion> }] : []),
      ]} />
      {puedeRegistrar && saldo > 0 && (
        <div className="mt-6 border-t border-borde pt-5">
          <h3 className="mb-3 text-lg">{cliente ? "Registrar abono" : "Registrar pago"}</h3>
          {/* key: after a payment the form restarts with the new balance as the suggested value */}
          <FormularioCampos key={saldo} accion={registrarPago.bind(null, tipo, id)} campos={CAMPOS_PAGO} valores={{ valor: saldo }} enviar={cliente ? "Registrar abono" : "Registrar pago"} />
        </div>
      )}
    </Panel>
  );
}
