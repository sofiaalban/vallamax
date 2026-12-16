"use client";
import { createContext, startTransition, useActionState, useContext, useId, useRef, useState, type ReactNode } from "react";
import { type Campo, valorInicial } from "@/lib/campos";
import type { EstadoForm } from "@/lib/tipos";

type AccionForm = (previo: EstadoForm, f: FormData) => Promise<EstadoForm>;
const Errores = createContext<Record<string, string>>({});

export function Formulario({ accion, children, enviar = "Guardar", peligro, limpiar }: {
  accion: AccionForm; children?: ReactNode; enviar?: string; peligro?: boolean; limpiar?: boolean;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [estado, despachar, pendiente] = useActionState<EstadoForm, FormData>(async (previo, datos) => {
    const r = await accion(previo, datos);
    if (r?.ok && limpiar) ref.current?.reset();
    return r ?? {};
  }, {});
  return (
    <Errores.Provider value={estado.campos ?? {}}>
      {/* onSubmit instead of "action": React clears the form after an action, and a typo must not erase everything typed. */}
      <form ref={ref} noValidate onSubmit={(e) => { e.preventDefault(); const datos = new FormData(e.currentTarget); startTransition(() => despachar(datos)); }}>
        {children}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button className={`btn ${peligro ? "btn-peligro" : "btn-primario"}`} disabled={pendiente}>{pendiente ? "Un momento…" : enviar}</button>
          <p role="status" className={estado.error ? "font-medium text-rojo-tinta" : "font-medium text-verde-tinta"}>{!pendiente && (estado.error ?? estado.ok)}</p>
        </div>
      </form>
    </Errores.Provider>
  );
}

type Opciones = Record<string, { valor: string; texto: string }[]>;

export function CampoEntrada({ campo: c, valor, opciones, onChange }: { campo: Campo; valor?: unknown; opciones?: Opciones; onChange?: (v: string) => void }) {
  const id = useId();
  const error = useContext(Errores)[c.nombre];
  const v = valor ?? valorInicial(c) ?? "";
  const comun = {
    id, name: c.nombre, className: "entrada", required: c.requerido, "aria-invalid": Boolean(error), "aria-describedby": error || c.ayuda ? `${id}-nota` : undefined,
    onChange: onChange && ((e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => onChange(e.target.value)),
  };
  const nota = (error || c.ayuda) && <p id={`${id}-nota`} className={`mt-1 text-sm ${error ? "font-medium text-rojo-tinta" : "text-gris"}`}>{error ?? c.ayuda}</p>;

  if (c.tipo === "casilla") {
    return (
      <div className={c.ancho ? "sm:col-span-2" : "self-end"}>
        <label className="flex items-center gap-2.5 py-2 font-medium"><input type="checkbox" name={c.nombre} defaultChecked={Boolean(valor ?? c.inicial)} className="size-5 accent-via" />{c.etiqueta}</label>
      </div>
    );
  }
  return (
    <div className={c.ancho ? "sm:col-span-2" : ""}>
      <label htmlFor={id} className="etiqueta">{c.etiqueta}{!c.requerido && c.tipo !== "seleccion" && <span className="font-normal text-gris"> (opcional)</span>}</label>
      {c.tipo === "seleccion" ? (
        <select {...comun} defaultValue={String(v)}>
          {c.relacion && <option value="">{c.requerido ? "Elige…" : "Ninguno"}</option>}
          {c.relacion
            ? opciones?.[c.relacion]?.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)
            : Object.entries(c.opciones ?? {}).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
      ) : c.tipo === "area" ? (
        <textarea {...comun} defaultValue={String(v)} rows={c.nombre.startsWith("condiciones") ? 10 : 3} />
      ) : (
        <input {...comun} defaultValue={String(v)}
          type={{ texto: "text", clave: "password", correo: "email", fecha: "date", numero: "number", dinero: "number" }[c.tipo]}
          {...((c.tipo === "numero" || c.tipo === "dinero") && { min: c.min ?? 0, max: c.max, step: c.paso ?? (c.tipo === "dinero" ? "1" : "any"), inputMode: "decimal" as const })} />
      )}
      {nota}
    </div>
  );
}

/** Form built from a list of fields. */
export function FormularioCampos({ accion, campos, valores, opciones, enviar, limpiar }: {
  accion: AccionForm; campos: Campo[]; valores?: object; opciones?: Opciones; enviar?: string; limpiar?: boolean;
}) {
  const v = valores as Record<string, unknown> | undefined;
  return (
    <Formulario accion={accion} enviar={enviar} limpiar={limpiar}>
      <div className="grid gap-4 sm:grid-cols-2">
        {campos.map((c) => <CampoEntrada key={c.nombre} campo={c} valor={v?.[c.nombre]} opciones={opciones} />)}
      </div>
    </Formulario>
  );
}

/** One-click operation. With "confirmar", the first click explains what will happen and the second does it. */
export function BotonAccion({ accion, children, confirmar, clase = "btn" }: { accion: () => Promise<EstadoForm>; children: ReactNode; confirmar?: string; clase?: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, ejecutar, pendiente] = useActionState<EstadoForm>(async () => { const r = await accion(); setAbierto(false); return r ?? {}; }, {});
  const correr = () => startTransition(() => ejecutar());
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {abierto ? (
        <>
          <span className="text-sm">{confirmar}</span>
          <button type="button" className={`${clase} btn-corto`} disabled={pendiente} onClick={correr}>{pendiente ? "Un momento…" : "Sí, continuar"}</button>
          <button type="button" className="btn btn-corto" onClick={() => setAbierto(false)}>No</button>
        </>
      ) : (
        <button type="button" className={clase} disabled={pendiente} onClick={() => (confirmar ? setAbierto(true) : correr())}>{pendiente ? "Un momento…" : children}</button>
      )}
      <span role="status" className={`text-sm font-medium ${estado.error ? "text-rojo-tinta" : "text-verde-tinta"}`}>{!pendiente && !abierto && (estado.error ?? estado.ok)}</span>
    </span>
  );
}
