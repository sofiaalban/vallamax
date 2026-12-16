"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mensajeError } from "@/lib/errores";
import { programarSync } from "@/lib/google/sincronizar";
import { exigir } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { EstadoForm } from "@/lib/tipos";

// The line editors send their rows as JSON in one hidden field.
const json = <T extends z.ZodType>(esquema: T) => z.string().transform((s, ctx) => {
  try { return JSON.parse(s) as unknown; } catch { ctx.addIssue("Datos incompletos."); return z.NEVER; }
}).pipe(esquema);

const uuid = z.uuid("Elige una opción de la lista.");
const dinero = z.number("Escribe el valor.").min(0, "El valor no puede ser negativo.").max(99_999_999_999);
const meses = z.number("Escribe los meses.").int("Usa meses completos.").min(1, "Mínimo 1 mes.").max(120, "Máximo 120 meses.");
const fecha = z.iso.date("Escribe una fecha válida.");
const iva = z.coerce.number("Escribe el IVA.").min(0).max(100, "El IVA va de 0 a 100.");
const periodicidad = z.enum(["mensual", "bimestral", "trimestral", "semestral", "anual", "unico"]);
const descripcion = z.string().trim().min(1, "Describe cada línea.").max(500);
const cantidad = z.number("Escribe la cantidad.").positive("La cantidad debe ser mayor que cero.").max(99_999_999);

const servicio = z.object({ descripcion, cantidad, valor_unitario: dinero });
const item = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("valla"), valla_id: uuid, descripcion, cantidad: z.literal(1), meses, valor_unitario: dinero }),
  z.object({ tipo: z.enum(["impresion_lona", "instalacion", "otro"]), descripcion, cantidad, meses: z.literal(1), valor_unitario: dinero }),
]);

function leer<T extends z.ZodType>(esquema: T, f: FormData): { datos: z.output<T>; error?: never } | { error: string; datos?: never } {
  const r = esquema.safeParse(Object.fromEntries(f));
  return r.success ? { datos: r.data } : { error: r.error.issues[0].message };
}

export async function guardarCotizacion(id: string | null, _previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("operacion");
  const { datos: d, error: invalido } = leer(z.object({
    cliente_id: uuid, modalidad: z.enum(["alquiler", "impresion", "completo"]), fecha, valida_hasta: fecha, iva_pct: iva,
    condiciones: z.string().max(5000), items: json(z.array(item).min(1, "Agrega al menos una línea.").max(100)),
  }).refine((v) => v.valida_hasta >= v.fecha, "La vigencia no puede terminar antes de la fecha de la cotización."), f);
  if (!d) return { error: invalido };
  const supabase = await crearCliente();
  const { data, error } = await supabase.rpc("guardar_cotizacion", {
    p_id: id, p_cliente_id: d.cliente_id, p_modalidad: d.modalidad, p_fecha: d.fecha, p_valida_hasta: d.valida_hasta,
    p_iva_pct: d.iva_pct, p_condiciones: d.condiciones, p_items: d.items,
  });
  if (error) return { error: mensajeError(error) };
  revalidatePath("/", "layout");
  redirect(`/cotizaciones/${data}`);
}

export async function cambiarEstadoCotizacion(id: string, estado: string): Promise<EstadoForm> {
  await exigir("operacion");
  const supabase = await crearCliente();
  const { error } = await supabase.rpc("cambiar_estado_cotizacion", { p_id: id, p_estado: estado });
  if (error) return { error: mensajeError(error) };
  revalidatePath("/", "layout");
  return { ok: "Estado actualizado." };
}

export async function convertirEnContrato(id: string, _previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("operacion");
  const { datos: d, error: invalido } = leer(z.object({ fecha_inicio: fecha, periodicidad }), f);
  if (!d) return { error: invalido };
  const supabase = await crearCliente();
  const { data, error } = await supabase.rpc("convertir_en_contrato", { p_cotizacion_id: id, p_inicio: d.fecha_inicio, p_periodicidad: d.periodicidad });
  if (error) return { error: mensajeError(error) };
  programarSync();
  revalidatePath("/", "layout");
  redirect(`/contratos/${data}`);
}

export async function convertirEnFactura(id: string): Promise<EstadoForm> {
  const supabase = await crearCliente();
  const { data, error } = await supabase.rpc("convertir_en_factura", { p_cotizacion_id: id });
  if (error) return { error: mensajeError(error) };
  programarSync();
  revalidatePath("/", "layout");
  redirect(`/facturas/${data}`);
}

export async function crearContrato(_previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("operacion");
  const { datos: d, error: invalido } = leer(z.object({
    cliente_id: uuid, fecha_inicio: fecha, periodicidad, iva_pct: iva, condiciones: z.string().max(20_000),
    vallas: json(z.array(z.object({ valla_id: uuid, meses, canon_mensual: dinero })).min(1, "Agrega al menos una valla.").max(100)),
    servicios: json(z.array(servicio).max(50)),
  }), f);
  if (!d) return { error: invalido };
  const supabase = await crearCliente();
  const { data, error } = await supabase.rpc("crear_contrato", {
    p_cliente_id: d.cliente_id, p_inicio: d.fecha_inicio, p_periodicidad: d.periodicidad, p_iva_pct: d.iva_pct,
    p_condiciones: d.condiciones, p_vallas: d.vallas, p_servicios: d.servicios,
  });
  if (error) return { error: mensajeError(error) };
  programarSync();
  revalidatePath("/", "layout");
  redirect(`/contratos/${data}`);
}

export async function editarContrato(id: string, _previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("operacion");
  const { datos: d, error: invalido } = leer(z.object({
    condiciones: z.string().max(20_000), firmado_en: z.union([z.literal("").transform(() => null), fecha]),
  }), f);
  if (!d) return { error: invalido };
  const supabase = await crearCliente();
  const { error } = await supabase.from("contratos").update(d).eq("id", id);
  if (error) return { error: mensajeError(error) };
  revalidatePath("/", "layout");
  return { ok: "Contrato guardado." };
}

export async function cancelarContrato(id: string, _previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("admin");
  const { datos: d, error: invalido } = leer(z.object({ fecha, motivo: z.string().trim().min(3, "Escribe el motivo.").max(500) }), f);
  if (!d) return { error: invalido };
  const supabase = await crearCliente();
  const { error } = await supabase.rpc("cancelar_contrato", { p_id: id, p_fecha: d.fecha, p_motivo: d.motivo });
  if (error) return { error: mensajeError(error) };
  programarSync();
  revalidatePath("/", "layout");
  return { ok: "Contrato cancelado." };
}

export async function crearFactura(_previo: EstadoForm, f: FormData): Promise<EstadoForm> {
  await exigir("finanzas");
  const { datos: d, error: invalido } = leer(z.object({
    cliente_id: uuid, fecha_emision: fecha, fecha_vencimiento: fecha, iva_pct: iva, notas: z.string().max(2000),
    servicios: json(z.array(servicio).min(1, "Agrega al menos una línea.").max(100)),
  }).refine((v) => v.fecha_vencimiento >= v.fecha_emision, "El vencimiento no puede ser anterior a la emisión."), f);
  if (!d) return { error: invalido };
  const supabase = await crearCliente();
  const { data, error } = await supabase.rpc("crear_factura", {
    p_cliente_id: d.cliente_id, p_emision: d.fecha_emision, p_vencimiento: d.fecha_vencimiento, p_iva_pct: d.iva_pct, p_notas: d.notas, p_items: d.servicios,
  });
  if (error) return { error: mensajeError(error) };
  programarSync();
  revalidatePath("/", "layout");
  redirect(`/facturas/${data}`);
}
