import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { crearCliente } from "./supabase/servidor";
import type { Configuracion } from "./tipos";

interface Respuesta { data: unknown; error: { message: string } | null; count?: number | null }

/** Awaits a list query and types its rows; an error goes to error.tsx instead of looking like an empty list. */
export async function filas<T>(consulta: PromiseLike<Respuesta>): Promise<T[]> {
  const { data, error } = await consulta;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

/** One row by id, or the 404 page. */
export async function porId<T>(tabla: string, id: string): Promise<T> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await crearCliente();
  const { data, error } = await supabase.from(tabla).select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) notFound();
  return data as T;
}

export const POR_PAGINA = 50;

/** Page N of a list plus the total, for tables that grow. */
export async function paginar<T>(consulta: { range(a: number, b: number): PromiseLike<Respuesta> }, pagina: number) {
  const { data, error, count } = await consulta.range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  if (error) throw new Error(error.message);
  return { filas: (data ?? []) as T[], total: count ?? 0 };
}

/** Supabase returns at most 1000 rows per request; reports need all of them, or totals would be wrong. */
export async function todas<T>(crear: () => { range(a: number, b: number): PromiseLike<Respuesta> }): Promise<T[]> {
  const LOTE = 1000;
  const salida: T[] = [];
  for (let i = 0; ; i += LOTE) {
    const lote = await filas<T>(crear().range(i, i + LOTE - 1));
    salida.push(...lote);
    if (lote.length < LOTE) return salida;
  }
}

/** Builds the "or" filter of a search box. Characters that could break out of the quoted value are removed. */
export function busqueda(texto: string, columnas: string[]) {
  const limpio = texto.trim().replace(/[\\"*]/g, " ");
  return columnas.map((c) => `${c}.ilike."%${limpio}%"`).join(",");
}

export const obtenerConfiguracion = cache(async (): Promise<Configuracion> => {
  const supabase = await crearCliente();
  const { data, error } = await supabase.from("configuracion").select("*").eq("id", 1).single<Configuracion>();
  if (error) throw new Error(error.message);
  return data;
});

export type Opcion = { valor: string; texto: string };

/** Options for a select: id + readable text. */
export async function opciones(tabla: "clientes" | "proveedores" | "vallas" | "vehiculos"): Promise<Opcion[]> {
  const supabase = await crearCliente();
  const columnas = { clientes: "id, a:nombre, b:documento", proveedores: "id, a:nombre, b:documento", vallas: "id, a:codigo, b:nombre", vehiculos: "id, a:placa, b:marca" }[tabla];
  const lista = await todas<{ id: string; a: string; b: string }>(() => supabase.from(tabla).select(columnas).order(columnas.match(/a:(\w+)/)![1]).order("id"));
  return lista.map((f) => ({ valor: f.id, texto: f.b ? `${f.a} (${f.b})` : f.a }));
}

/** Reads a searchParams value as a single string. */
export const texto = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
export type Busqueda = Promise<Record<string, string | string[] | undefined>>;
