import Link from "next/link";
import { TablaInforme } from "@/components/tabla-informe";
import { Pagina, Panel } from "@/components/ui";
import { type Busqueda, opciones } from "@/lib/datos";
import { estados } from "@/lib/etiquetas";
import { type ClaveInforme, generarInforme, INFORMES, leerFiltros, usaFiltro } from "@/lib/informes";

export const metadata = { title: "Informes" };

export default async function Informes({ searchParams }: { searchParams: Busqueda }) {
  const f = leerFiltros(await searchParams);
  const [conCliente, conProveedor] = [usaFiltro(f.tipo, "cliente"), usaFiltro(f.tipo, "proveedor")];
  const [informe, clientes, proveedores] = await Promise.all([generarInforme(f), conCliente ? opciones("clientes") : [], conProveedor ? opciones("proveedores") : []]);
  const url = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  return (
    <Pagina titulo="Informes" acciones={<>
      <a className="btn" href={`/api/informes?${url}`} download>Descargar CSV</a>
      <a className="btn btn-primario" href={`/imprimir/informe?${url}`} target="_blank">Imprimir o PDF</a></>}>
      <nav aria-label="Tipo de informe" className="flex flex-wrap gap-2">
        {(Object.keys(INFORMES) as ClaveInforme[]).map((k) => <Link key={k} href={`/informes?tipo=${k}&desde=${f.desde}&hasta=${f.hasta}`} aria-current={k === f.tipo ? "page" : undefined} className={`btn btn-corto ${k === f.tipo ? "border-via bg-verde-suave text-via" : ""}`}>{INFORMES[k].titulo}</Link>)}
      </nav>
      <Panel titulo={informe.titulo} accion={<span className="text-sm text-gris">{INFORMES[f.tipo].detalle}</span>}>
        <form className="mb-5 flex flex-wrap items-end gap-3">
          <input type="hidden" name="tipo" value={f.tipo} />
          {usaFiltro(f.tipo, "fechas") && <>
            <label><span className="etiqueta">Desde</span><input className="entrada" type="date" name="desde" defaultValue={f.desde} /></label>
            <label><span className="etiqueta">Hasta</span><input className="entrada" type="date" name="hasta" defaultValue={f.hasta} /></label></>}
          {conCliente && <label className="min-w-0"><span className="etiqueta">Cliente</span><select className="entrada" name="cliente" defaultValue={f.cliente}><option value="">Todos</option>{clientes.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}</select></label>}
          {conProveedor && <label className="min-w-0"><span className="etiqueta">Proveedor</span><select className="entrada" name="proveedor" defaultValue={f.proveedor}><option value="">Todos</option>{proveedores.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}</select></label>}
          {usaFiltro(f.tipo, "estado") && <label><span className="etiqueta">Estado</span><select className="entrada" name="estado" defaultValue={f.estado}><option value="">Todos</option>{Object.entries(estados(...INFORMES[f.tipo].estados)).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>}
          <button className="btn">Generar</button>
        </form>
        <TablaInforme informe={informe} />
      </Panel>
    </Pagina>
  );
}
