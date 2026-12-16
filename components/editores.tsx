"use client";
import { useId, useState } from "react";
import { MODALIDADES, PERIODICIDADES, TIPOS_ITEM } from "@/lib/etiquetas";
import { fecha, pesos, sumarDias } from "@/lib/formato";
import { planFacturas } from "@/lib/plan";
import type { Configuracion, EstadoForm, EstadoValla, Modalidad, Periodicidad, TipoItem } from "@/lib/tipos";
import { Formulario } from "./formulario";

type AccionForm = (previo: EstadoForm, f: FormData) => Promise<EstadoForm>;
type Opcion = { valor: string; texto: string };
export interface VallaCatalogo { id: string; codigo: string; nombre: string; ancho_m: number; alto_m: number; canon_mensual: number; estado: EstadoValla }

// Numbers stay as text while the person types; they are converted when calculating and sending.
interface Linea { clave: number; tipo: TipoItem; valla_id: string; descripcion: string; cantidad: string; meses: string; valor: string }
let contador = 0;
const linea = (tipo: TipoItem, l: Partial<Linea> = {}): Linea => ({ clave: ++contador, tipo, valla_id: "", descripcion: "", cantidad: "1", meses: "1", valor: "0", ...l });
const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const totalLinea = (l: Linea) => Math.round((num(l.cantidad) || 0) * (num(l.meses) || 0) * (num(l.valor) || 0));
const medida = (v: VallaCatalogo) => `${v.ancho_m} x ${v.alto_m} m`;

function Campo({ etiqueta, children, clase = "" }: { etiqueta: string; children: (id: string) => React.ReactNode; clase?: string }) {
  const id = useId();
  return <div className={clase}><label htmlFor={id} className="etiqueta">{etiqueta}</label>{children(id)}</div>;
}

/** Editable list of lines, shared by quotes, contracts and manual invoices. */
function Lineas({ lineas, cambiar, vallas, unidadValla = "Canon mensual" }: {
  lineas: Linea[]; cambiar: (f: (l: Linea[]) => Linea[]) => void; vallas: VallaCatalogo[]; unidadValla?: string;
}) {
  const editar = (clave: number, cambio: Partial<Linea>) => cambiar((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambio } : l)));
  const elegirValla = (clave: number, id: string) => {
    const v = vallas.find((x) => x.id === id);
    editar(clave, v ? { valla_id: id, valor: String(v.canon_mensual), descripcion: `Alquiler valla ${v.codigo}, ${v.nombre} (${medida(v)})` } : { valla_id: "" });
  };
  if (!lineas.length) return <p className="rounded-md border border-dashed border-gris/50 px-4 py-5 text-gris">Todavía no hay líneas. Agrega la primera abajo.</p>;
  return (
    <ul className="divide-y divide-borde border-y border-borde">
      {lineas.map((l) => (
        <li key={l.clave} className="grid grid-cols-2 gap-3 py-4 md:grid-cols-[minmax(0,1fr)_6rem_10rem_9rem_auto] md:items-end">
          {l.tipo === "valla" ? (
            <Campo etiqueta="Valla" clase="col-span-2 md:col-span-1">{(id) => (
              <select id={id} className="entrada" value={l.valla_id} onChange={(e) => elegirValla(l.clave, e.target.value)}>
                <option value="">Elige la valla…</option>
                {vallas.map((v) => <option key={v.id} value={v.id}>{v.codigo}, {v.nombre} ({medida(v)}){v.estado === "disponible" ? "" : ` [${v.estado}]`}</option>)}
              </select>)}</Campo>
          ) : (
            <Campo etiqueta={TIPOS_ITEM[l.tipo]} clase="col-span-2 md:col-span-1">{(id) => (
              <input id={id} className="entrada" value={l.descripcion} placeholder="Descripción" onChange={(e) => editar(l.clave, { descripcion: e.target.value })} />)}</Campo>
          )}
          {l.tipo === "valla" ? (
            <Campo etiqueta="Meses">{(id) => <input id={id} type="number" min={1} max={120} step={1} className="entrada" value={l.meses} onChange={(e) => editar(l.clave, { meses: e.target.value })} />}</Campo>
          ) : (
            <Campo etiqueta={l.tipo === "impresion_lona" ? "m²" : "Cantidad"}>{(id) => <input id={id} type="number" min={0} step="any" className="entrada" value={l.cantidad} onChange={(e) => editar(l.clave, { cantidad: e.target.value })} />}</Campo>
          )}
          <Campo etiqueta={l.tipo === "valla" ? unidadValla : l.tipo === "impresion_lona" ? "Valor por m²" : "Valor unitario"}>{(id) => (
            <input id={id} type="number" min={0} step={1} className="entrada" value={l.valor} onChange={(e) => editar(l.clave, { valor: e.target.value })} />)}</Campo>
          <p className="cifra self-end pb-2.5 font-semibold md:text-right">{pesos(totalLinea(l))}</p>
          <button type="button" className="btn btn-corto mb-1 justify-self-end" onClick={() => cambiar((ls) => ls.filter((x) => x.clave !== l.clave))}>Quitar</button>
        </li>
      ))}
    </ul>
  );
}

function Totales({ subtotal, iva }: { subtotal: number; iva: number }) {
  const valorIva = Math.round((subtotal * iva) / 100);
  return (
    <dl className="cifra ml-auto grid w-full max-w-xs grid-cols-2 content-start gap-y-1 text-right">
      <dt className="text-left text-gris">Subtotal</dt><dd>{pesos(subtotal)}</dd>
      <dt className="text-left text-gris">IVA {iva || 0} %</dt><dd>{pesos(valorIva)}</dd>
      <dt className="border-t border-asfalto pt-2 text-left text-lg font-bold">Total</dt><dd className="border-t border-asfalto pt-2 text-lg font-bold">{pesos(subtotal + valorIva)}</dd>
    </dl>
  );
}

function SelectCliente({ clientes, valor }: { clientes: Opcion[]; valor?: string }) {
  return (
    <Campo etiqueta="Cliente" clase="sm:col-span-2">{(id) => (
      <select id={id} name="cliente_id" defaultValue={valor ?? ""} className="entrada">
        <option value="">Elige el cliente…</option>
        {clientes.map((c) => <option key={c.valor} value={c.valor}>{c.texto}</option>)}
      </select>)}</Campo>
  );
}
const Entrada = ({ etiqueta, ...p }: { etiqueta: string } & React.InputHTMLAttributes<HTMLInputElement>) => <Campo etiqueta={etiqueta}>{(id) => <input id={id} className="entrada" {...p} />}</Campo>;
const Area = ({ etiqueta, nombre, valor, filas = 4 }: { etiqueta: string; nombre: string; valor: string; filas?: number }) => (
  <Campo etiqueta={etiqueta}>{(id) => <textarea id={id} name={nombre} rows={filas} defaultValue={valor} className="entrada" />}</Campo>
);

const comoServicios = (ls: Linea[]) => JSON.stringify(ls.map((l) => ({ descripcion: l.descripcion, cantidad: num(l.cantidad), valor_unitario: num(l.valor) })));

export interface CotizacionInicial {
  cliente_id: string; modalidad: Modalidad; fecha: string; valida_hasta: string; iva_pct: number; condiciones: string;
  items: { tipo: TipoItem; valla_id: string | null; descripcion: string; cantidad: number; meses: number; valor_unitario: number }[];
}

export function EditorCotizacion({ accion, clientes, vallas, config, hoy, clienteId, inicial }: {
  accion: AccionForm; clientes: Opcion[]; vallas: VallaCatalogo[]; config: Configuracion; hoy: string; clienteId?: string; inicial?: CotizacionInicial;
}) {
  const [modalidad, setModalidad] = useState<Modalidad>(inicial?.modalidad ?? "completo");
  const [iva, setIva] = useState(String(inicial?.iva_pct ?? config.iva_pct));
  const [elegida, setElegida] = useState("");
  const [lineas, setLineas] = useState<Linea[]>(() => (inicial?.items ?? []).map((i) => linea(i.tipo, {
    valla_id: i.valla_id ?? "", descripcion: i.descripcion, cantidad: String(i.cantidad), meses: String(i.meses), valor: String(i.valor_unitario) })));

  const lona = (v?: VallaCatalogo) => linea("impresion_lona", v
    ? { descripcion: `Impresión de lona ${medida(v)} para valla ${v.codigo}`, cantidad: String(Math.round(v.ancho_m * v.alto_m * 100) / 100), valor: String(config.precio_lona_m2) }
    : { descripcion: "Impresión de lona", valor: String(config.precio_lona_m2) });
  const instalacion = (v?: VallaCatalogo) => linea("instalacion", { descripcion: v ? `Instalación de lona en valla ${v.codigo}` : "Instalación de lona", valor: String(config.precio_instalacion) });

  /** Adds what the chosen option includes for that billboard. Every line can be edited or removed afterwards. */
  function agregarValla() {
    const v = vallas.find((x) => x.id === elegida);
    if (!v) return;
    const alquiler = linea("valla", { valla_id: v.id, valor: String(v.canon_mensual), descripcion: `Alquiler valla ${v.codigo}, ${v.nombre} (${medida(v)})` });
    setLineas((ls) => [...ls, ...{ completo: [alquiler, lona(v), instalacion(v)], alquiler: [alquiler], impresion: [lona(v)] }[modalidad]]);
    setElegida("");
  }

  const subtotal = lineas.reduce((t, l) => t + totalLinea(l), 0);
  const items = lineas.map((l) => ({ tipo: l.tipo, ...(l.tipo === "valla" && { valla_id: l.valla_id }), descripcion: l.descripcion, cantidad: num(l.cantidad), meses: num(l.meses), valor_unitario: num(l.valor) }));
  return (
    <Formulario accion={accion} enviar="Guardar cotización">
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SelectCliente clientes={clientes} valor={inicial?.cliente_id ?? clienteId} />
        <Entrada etiqueta="Fecha" name="fecha" type="date" defaultValue={inicial?.fecha ?? hoy} />
        <Entrada etiqueta="Válida hasta" name="valida_hasta" type="date" defaultValue={inicial?.valida_hasta ?? sumarDias(hoy, config.dias_vigencia_cotizacion)} />
      </div>
      <fieldset className="mt-6">
        <legend className="etiqueta">¿Qué quiere el cliente?</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.entries(MODALIDADES) as [Modalidad, string][]).map(([v, t]) => (
            <label key={v} className={`cursor-pointer rounded-md border px-4 pt-2.5 pb-2 font-medium has-focus-visible:outline-3 has-focus-visible:outline-azul-tinta ${modalidad === v ? "border-via bg-verde-suave text-via" : "border-borde"}`}>
              <input type="radio" name="modalidad" value={v} checked={modalidad === v} onChange={() => setModalidad(v)} className="mr-2 accent-via" />{t}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-6 mb-3 flex flex-wrap items-end gap-3">
        <Campo etiqueta={modalidad === "impresion" ? "Agregar lona para la valla" : "Agregar valla"} clase="min-w-0 flex-1 basis-64">{(id) => (
          <select id={id} className="entrada" value={elegida} onChange={(e) => setElegida(e.target.value)}>
            <option value="">Elige la valla…</option>
            {vallas.map((v) => <option key={v.id} value={v.id}>{v.codigo}, {v.nombre} ({medida(v)}){v.estado === "disponible" ? "" : ` [${v.estado}]`}</option>)}
          </select>)}</Campo>
        <button type="button" className="btn" disabled={!elegida} onClick={agregarValla}>Agregar</button>
      </div>
      <Lineas lineas={lineas} cambiar={setLineas} vallas={vallas} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-corto" onClick={() => setLineas((ls) => [...ls, lona()])}>Lona de otra medida</button>
        <button type="button" className="btn btn-corto" onClick={() => setLineas((ls) => [...ls, instalacion()])}>Instalación</button>
        <button type="button" className="btn btn-corto" onClick={() => setLineas((ls) => [...ls, linea("otro")])}>Otro servicio</button>
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <div className="max-w-40"><Entrada etiqueta="IVA (%)" name="iva_pct" type="number" min={0} max={100} step="any" value={iva} onChange={(e) => setIva(e.target.value)} /></div>
          <Area etiqueta="Condiciones" nombre="condiciones" valor={inicial?.condiciones ?? config.condiciones_cotizacion} />
        </div>
        <Totales subtotal={subtotal} iva={Number(iva)} />
      </div>
    </Formulario>
  );
}

export function EditorContrato({ accion, clientes, vallas, config, hoy, clienteId, vallaId }: {
  accion: AccionForm; clientes: Opcion[]; vallas: VallaCatalogo[]; config: Configuracion; hoy: string; clienteId?: string; vallaId?: string;
}) {
  const [inicio, setInicio] = useState(hoy);
  const [periodicidad, setPeriodicidad] = useState<Periodicidad>("mensual");
  const [iva, setIva] = useState(String(config.iva_pct));
  const nueva = () => linea("valla", { meses: "3" });
  const [alquiladas, setAlquiladas] = useState<Linea[]>(() => {
    const v = vallas.find((x) => x.id === vallaId);
    return [{ ...nueva(), ...(v && { valla_id: v.id, valor: String(v.canon_mensual) }) }];
  });
  const [servicios, setServicios] = useState<Linea[]>([]);

  const items = alquiladas.map((l) => ({ valla_id: l.valla_id, meses: num(l.meses), canon_mensual: num(l.valor) }));
  const validos = items.every((i) => Number.isInteger(i.meses) && i.meses > 0 && i.meses <= 120 && i.canon_mensual >= 0);
  const plan = validos && inicio ? planFacturas(inicio, periodicidad, Number(iva) || 0, items, servicios.reduce((t, l) => t + totalLinea(l), 0)) : [];
  return (
    <Formulario accion={accion} enviar="Crear contrato">
      <input type="hidden" name="vallas" value={JSON.stringify(items)} />
      <input type="hidden" name="servicios" value={comoServicios(servicios)} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <SelectCliente clientes={clientes} valor={clienteId} />
        <Entrada etiqueta="Inicio" name="fecha_inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        <Campo etiqueta="Se cobra cada">{(id) => (
          <select id={id} name="periodicidad" className="entrada" value={periodicidad} onChange={(e) => setPeriodicidad(e.target.value as Periodicidad)}>
            {Object.entries(PERIODICIDADES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>)}</Campo>
        <Entrada etiqueta="IVA (%)" name="iva_pct" type="number" min={0} max={100} step="any" value={iva} onChange={(e) => setIva(e.target.value)} />
      </div>
      <h3 className="mt-6 mb-2 text-lg">Vallas alquiladas</h3>
      <Lineas lineas={alquiladas} cambiar={setAlquiladas} vallas={vallas} />
      <button type="button" className="btn btn-corto mt-3" onClick={() => setAlquiladas((l) => [...l, nueva()])}>Agregar valla</button>
      <h3 className="mt-6 mb-2 text-lg">Servicios de una sola vez</h3>
      {servicios.length > 0 && <Lineas lineas={servicios} cambiar={setServicios} vallas={vallas} />}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-corto" onClick={() => setServicios((l) => [...l, linea("impresion_lona", { descripcion: "Impresión de lona", valor: String(config.precio_lona_m2) })])}>Impresión de lona</button>
        <button type="button" className="btn btn-corto" onClick={() => setServicios((l) => [...l, linea("instalacion", { descripcion: "Instalación de lona", valor: String(config.precio_instalacion) })])}>Instalación</button>
        <button type="button" className="btn btn-corto" onClick={() => setServicios((l) => [...l, linea("otro")])}>Otro servicio</button>
      </div>
      {plan.length > 0 && (
        <div className="mt-6 rounded-md bg-niebla p-4">
          <p className="font-semibold">{plan.length === 1 ? "Se programará 1 factura" : `Se programarán ${plan.length} facturas`} con pago anticipado, por {pesos(plan.reduce((t, p) => t + p.total, 0))} en total</p>
          <ol className="cifra mt-2 grid gap-x-8 gap-y-1 sm:grid-cols-2">
            {plan.slice(0, 24).map((p, i) => <li key={p.desde} className="flex justify-between gap-3"><span>{i + 1}. {fecha(p.desde)} a {fecha(p.hasta)}</span><span className="font-semibold">{pesos(p.total)}</span></li>)}
          </ol>
          {plan.length > 24 && <p className="mt-1 text-sm text-gris">Y {plan.length - 24} más.</p>}
        </div>
      )}
      <div className="mt-6"><Area etiqueta="Cláusulas" nombre="condiciones" valor={config.condiciones_contrato} filas={8} /></div>
    </Formulario>
  );
}

export function EditorFactura({ accion, clientes, config, hoy, clienteId }: { accion: AccionForm; clientes: Opcion[]; config: Configuracion; hoy: string; clienteId?: string }) {
  const [iva, setIva] = useState(String(config.iva_pct));
  const [lineas, setLineas] = useState<Linea[]>(() => [linea("otro")]);
  return (
    <Formulario accion={accion} enviar="Crear factura">
      <input type="hidden" name="servicios" value={comoServicios(lineas)} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <SelectCliente clientes={clientes} valor={clienteId} />
        <Entrada etiqueta="Fecha de emisión" name="fecha_emision" type="date" defaultValue={hoy} />
        <Entrada etiqueta="Vence" name="fecha_vencimiento" type="date" defaultValue={sumarDias(hoy, config.dias_pago_factura)} />
        <Entrada etiqueta="IVA (%)" name="iva_pct" type="number" min={0} max={100} step="any" value={iva} onChange={(e) => setIva(e.target.value)} />
      </div>
      <h3 className="mt-6 mb-2 text-lg">Detalle</h3>
      <Lineas lineas={lineas} cambiar={setLineas} vallas={[]} />
      <button type="button" className="btn btn-corto mt-3" onClick={() => setLineas((l) => [...l, linea("otro")])}>Agregar línea</button>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Area etiqueta="Notas" nombre="notas" valor="" filas={3} />
        <Totales subtotal={lineas.reduce((t, l) => t + totalLinea(l), 0)} iva={Number(iva)} />
      </div>
    </Formulario>
  );
}
