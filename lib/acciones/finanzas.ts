"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { type Campo, validarCampos } from "@/lib/campos";
import { CAMPOS_LIQUIDACION, CAMPOS_PAGO, CAMPOS_PAGO_IMPUESTO } from "@/lib/campos-finanzas";
import { mensajeError } from "@/lib/errores";
import { programarSync } from "@/lib/google/sincronizar";
import { exigir } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { EstadoForm } from "@/lib/tipos";

const REVISAR = "Revisa los campos marcados.";
function listo(ok: string): EstadoForm {
  programarSync();
  revalidatePath("/", "layout");
  return { ok };
}

export async function emitirFactura(id: string, _previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("finanzas");
  const campos: Campo[] = [{ nombre: "numero", etiqueta: "", tipo: "texto" }, { nombre: "fecha", etiqueta: "", tipo: "fecha", requerido: true }];
  const { datos, errores } = validarCampos(campos, f);
  if (errores) return { error: REVISAR, campos: errores };
  const supabase = await crearCliente();
  const { data, error } = await supabase.rpc("emitir_factura", { p_id: id, p_numero: datos.numero, p_fecha: datos.fecha });
  return error ? { error: mensajeError(error) } : listo(`Factura ${data} emitida.`);
}

export async function anularFactura(id: string, _previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("finanzas");
  const { datos, errores } = validarCampos([
    { nombre: "motivo", etiqueta: "", tipo: "texto", requerido: true }, { nombre: "reprogramar", etiqueta: "", tipo: "casilla" }], f);
  if (errores) return { error: REVISAR, campos: errores };
  const supabase = await crearCliente();
  const { data, error } = await supabase.rpc("anular_factura", { p_id: id, p_motivo: datos.motivo, p_reprogramar: datos.reprogramar });
  if (error) return { error: mensajeError(error) };
  const r = listo("Factura anulada.");
  if (data) redirect(`/facturas/${data}`);
  return r;
}

/** Payment received on an invoice, or made on a supplier bill. The database checks the balance. */
export async function registrarPago(tipo: "cliente" | "proveedor", id: string, _previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("finanzas");
  const { datos, errores } = validarCampos(CAMPOS_PAGO, f);
  if (errores) return { error: REVISAR, campos: errores };
  const supabase = await crearCliente();
  const { error } = tipo === "cliente"
    ? await supabase.from("pagos_clientes").insert({ ...datos, factura_id: id })
    : await supabase.from("pagos_proveedores").insert({ ...datos, cuenta_id: id });
  return error ? { error: mensajeError(error) } : listo(tipo === "cliente" ? "Abono registrado." : "Pago registrado.");
}

export async function guardarCuentaBancaria(proveedorId: string, _previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("finanzas");
  const { datos, errores } = validarCampos([
    { nombre: "banco", etiqueta: "", tipo: "texto", requerido: true },
    { nombre: "tipo_cuenta", etiqueta: "", tipo: "seleccion", opciones: { ahorros: "", corriente: "", billetera: "" } },
    { nombre: "numero", etiqueta: "", tipo: "texto", requerido: true }, { nombre: "titular", etiqueta: "", tipo: "texto" }], f);
  if (errores) return { error: REVISAR, campos: errores };
  const supabase = await crearCliente();
  const { error } = await supabase.from("proveedor_cuentas").insert({ ...datos, proveedor_id: proveedorId });
  if (error) return { error: mensajeError(error) };
  revalidatePath("/proveedores", "layout");
  return { ok: "Cuenta agregada." };
}

export async function guardarLiquidacion(id: string | null, _previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("finanzas");
  const { datos, errores } = validarCampos(CAMPOS_LIQUIDACION, f);
  if (errores) return { error: REVISAR, campos: errores };
  const supabase = await crearCliente();
  const fila = { ...datos, ajuste: datos.ajuste ?? 0 };
  const { data, error } = await (id ? supabase.from("liquidaciones").update(fila).eq("id", id).neq("estado", "pagada") : supabase.from("liquidaciones").insert(fila)).select("id");
  if (error) return { error: mensajeError(error) };
  if (!data.length) return { error: "Una liquidación pagada no se edita." };
  listo("");
  redirect(`/impuestos/${data[0].id}`);
}

export async function aprobarLiquidacion(id: string): Promise<EstadoForm> {
  await exigir("finanzas");
  const supabase = await crearCliente();
  const { error } = await supabase.from("liquidaciones").update({ estado: "pendiente_pago" }).eq("id", id).eq("estado", "calculada");
  return error ? { error: mensajeError(error) } : listo("Lista para pagar.");
}

export async function pagarLiquidacion(id: string, _previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("finanzas");
  const { datos, errores } = validarCampos(CAMPOS_PAGO_IMPUESTO, f);
  if (errores) return { error: REVISAR, campos: errores };
  const supabase = await crearCliente();
  const { error } = await supabase.from("liquidaciones").update({
    estado: "pagada", fecha_pago: datos.fecha_pago, metodo: datos.metodo, referencia: datos.referencia,
    certificado: datos.certificado_fecha ? "por_solicitar" : "no_requiere", certificado_fecha: datos.certificado_fecha,
  }).eq("id", id).eq("estado", "pendiente_pago");
  return error ? { error: mensajeError(error) } : listo("Impuesto pagado.");
}

export async function cambiarCertificado(id: string, certificado: "solicitado" | "recibido"): Promise<EstadoForm> {
  await exigir("finanzas");
  const supabase = await crearCliente();
  const { error } = await supabase.from("liquidaciones").update({ certificado }).eq("id", id).eq("estado", "pagada");
  return error ? { error: mensajeError(error) } : listo("Certificado actualizado.");
}

export async function guardarTipoImpuesto(id: string | null, _previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("finanzas");
  const { datos, errores } = validarCampos([
    { nombre: "nombre", etiqueta: "", tipo: "texto", requerido: true },
    { nombre: "modo", etiqueta: "", tipo: "seleccion", opciones: { porcentaje: "", por_mil: "", valor_unitario: "" } },
    { nombre: "tarifa", etiqueta: "", tipo: "numero", requerido: true }], f);
  if (errores) return { error: Object.values(errores)[0], campos: errores };
  const supabase = await crearCliente();
  const { error } = await (id ? supabase.from("tipos_impuesto").update(datos).eq("id", id) : supabase.from("tipos_impuesto").insert(datos));
  if (error) return { error: mensajeError(error) };
  revalidatePath("/configuracion");
  return { ok: "Guardado." };
}
