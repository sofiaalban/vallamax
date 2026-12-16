import { z } from "zod";
import { hoy } from "./formato";

/** One description per field drives both the form on screen and the validation on the server. */
export interface Campo {
  nombre: string;
  etiqueta: string;
  tipo: "texto" | "numero" | "dinero" | "fecha" | "seleccion" | "area" | "casilla" | "correo" | "clave";
  requerido?: boolean;
  opciones?: Record<string, string>;
  /** Options that come from a table. */
  relacion?: "clientes" | "proveedores" | "vallas" | "vehiculos";
  min?: number; max?: number; paso?: string;
  ancho?: boolean; // takes the full row
  ayuda?: string;
  inicial?: string | number | boolean | "hoy";
  mayusculas?: boolean;
}

const vacioANulo = (v: unknown) => (v === "" || v === undefined ? null : v);
const fechaIso = z.iso.date("Escribe una fecha válida.");

function esquemaCampo(c: Campo): z.ZodType {
  const falta = "Este dato es obligatorio.";
  switch (c.tipo) {
    case "casilla": return z.preprocess((v) => v === "on" || v === "true", z.boolean());
    case "numero": case "dinero": {
      const n = z.coerce.number("Escribe un número.").min(c.min ?? 0, `El mínimo es ${c.min ?? 0}.`).max(c.max ?? 99_999_999_999, "El valor es demasiado alto.");
      return c.requerido ? z.preprocess((v) => (v === "" ? undefined : v), z.union([z.undefined(), n]).refine((v) => v !== undefined, falta)) : z.preprocess(vacioANulo, n.nullable());
    }
    case "fecha": return c.requerido ? z.string(falta).min(1, falta).pipe(fechaIso) : z.preprocess(vacioANulo, fechaIso.nullable());
    case "seleccion": {
      const valor = c.relacion ? z.uuid("Elige una opción.") : z.enum(Object.keys(c.opciones!), "Elige una opción.");
      return c.requerido || !c.relacion ? valor : z.preprocess(vacioANulo, valor.nullable());
    }
    case "correo": return z.preprocess((v) => (v ?? ""), z.string().trim().pipe(c.requerido ? z.email("Escribe un correo válido.") : z.union([z.literal(""), z.email("Escribe un correo válido.")], "Escribe un correo válido.")));
    default: {
      const t = z.preprocess((v) => v ?? "", z.string().trim().max(5000, "El texto es demasiado largo.").transform((s) => (c.mayusculas ? s.toUpperCase() : s)));
      return c.requerido ? t.pipe(z.string().min(1, falta)) : t;
    }
  }
}

export type Validado = { datos: Record<string, unknown>; errores?: never } | { datos?: never; errores: Record<string, string> };

export function validarCampos(campos: Campo[], formulario: FormData): Validado {
  const datos: Record<string, unknown> = {};
  const errores: Record<string, string> = {};
  for (const c of campos) {
    const r = esquemaCampo(c).safeParse(formulario.get(c.nombre) ?? undefined);
    if (r.success) datos[c.nombre] = r.data;
    else errores[c.nombre] = r.error.issues[0].message;
  }
  return Object.keys(errores).length ? { errores } : { datos };
}

export const valorInicial = (c: Campo) => (c.inicial === "hoy" ? hoy() : c.inicial);
