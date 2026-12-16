"use client";
import { useId, useState } from "react";
import { CAMPOS_LIQUIDACION } from "@/lib/campos-finanzas";
import { MODOS } from "@/lib/etiquetas";
import { pesos } from "@/lib/formato";
import type { EstadoForm, Liquidacion, ModoTarifa, TipoImpuesto } from "@/lib/tipos";
import { CampoEntrada, Formulario } from "./formulario";

const DIVISOR: Record<ModoTarifa, number> = { porcentaje: 100, por_mil: 1000, valor_unitario: 1 };
const campo = (nombre: string) => CAMPOS_LIQUIDACION.find((c) => c.nombre === nombre)!;

export function LiquidacionForm({ accion, tipos, opciones, inicial }: {
  accion: (p: EstadoForm, f: FormData) => Promise<EstadoForm>; tipos: TipoImpuesto[];
  opciones: Record<string, { valor: string; texto: string }[]>; inicial?: Liquidacion;
}) {
  const id = useId();
  const primero = tipos.find((t) => t.id === inicial?.tipo_id) ?? tipos[0];
  const [tipo, setTipo] = useState(primero?.id ?? "");
  const [modo, setModo] = useState<ModoTarifa>(inicial?.modo ?? primero?.modo ?? "porcentaje");
  const [base, setBase] = useState(String(inicial?.base ?? ""));
  const [tarifa, setTarifa] = useState(String(inicial?.tarifa ?? primero?.tarifa ?? ""));
  const [ajuste, setAjuste] = useState(String(inicial?.ajuste ?? ""));
  const valor = Math.round((Number(base) * Number(tarifa)) / DIVISOR[modo]) + (Number(ajuste) || 0);

  const elegirTipo = (nuevo: string) => {
    const t = tipos.find((x) => x.id === nuevo);
    setTipo(nuevo);
    if (t) { setModo(t.modo); setTarifa(String(t.tarifa)); }
  };
  const numero = (nombre: string, etiqueta: string, v: string, cambiar: (s: string) => void) => (
    <div><label className="etiqueta" htmlFor={id + nombre}>{etiqueta}</label>
      <input id={id + nombre} name={nombre} type="number" step="any" className="entrada" value={v} onChange={(e) => cambiar(e.target.value)} /></div>
  );
  return (
    <Formulario accion={accion} enviar="Guardar liquidación">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="etiqueta" htmlFor={`${id}t`}>Impuesto</label>
          <select id={`${id}t`} name="tipo_id" className="entrada" value={tipo} onChange={(e) => elegirTipo(e.target.value)}>{tipos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}</select></div>
        <CampoEntrada campo={{ ...campo("periodo"), ayuda: "Ejemplo: 2026 o bimestre 6 de 2026" }} valor={inicial?.periodo} />
        <div><label className="etiqueta" htmlFor={`${id}m`}>Forma de cálculo</label>
          <select id={`${id}m`} name="modo" className="entrada" value={modo} onChange={(e) => setModo(e.target.value as ModoTarifa)}>{Object.entries(MODOS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>
        {numero("base", modo === "valor_unitario" ? "Unidades (vallas, m², UVT…)" : "Base gravable", base, setBase)}
        {numero("tarifa", { porcentaje: "Tarifa (%)", por_mil: "Tarifa (por mil)", valor_unitario: "Valor por unidad" }[modo], tarifa, setTarifa)}
        {numero("ajuste", "Sanciones (+) o descuentos (-)", ajuste, setAjuste)}
      </div>
      <p className="cifra my-5 rounded-md bg-niebla px-4 pt-3.5 pb-2.5 text-lg">Valor liquidado: <strong>{pesos(Number.isFinite(valor) ? valor : 0)}</strong></p>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoEntrada campo={campo("fecha_limite")} valor={inicial?.fecha_limite} />
        <CampoEntrada campo={campo("valla_id")} valor={inicial?.valla_id} opciones={opciones} />
        <CampoEntrada campo={campo("vehiculo_id")} valor={inicial?.vehiculo_id} opciones={opciones} />
        <CampoEntrada campo={campo("notas")} valor={inicial?.notas} />
      </div>
    </Formulario>
  );
}
