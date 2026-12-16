import { fecha, numero, pesos } from "@/lib/formato";
import { type Fila, type Formato, type Informe, totales } from "@/lib/informes";

const mostrar = (v: string | number | null | undefined, f?: Formato) => {
  if (v === null || v === undefined || v === "") return "";
  if (f === "dinero") return pesos(Number(v));
  if (f === "fecha") return fecha(String(v));
  if (f === "porcentaje") return `${numero(Math.round(Number(v) * 10) / 10)} %`;
  return f === "numero" ? numero(Number(v)) : String(v);
};
const derecha = (f?: Formato) => (f && f !== "fecha" ? "der" : "");

export function TablaInforme({ informe: i }: { informe: Informe }) {
  if (!i.filas.length) return <p className="py-6 text-gris">No hay datos con estos filtros.</p>;
  const t = totales(i);
  return (
    <div className="overflow-x-auto">
      <table className="tabla text-sm">
        <thead><tr>{i.columnas.map((c) => <th key={c.clave} scope="col" className={derecha(c.formato)}>{c.titulo}</th>)}</tr></thead>
        <tbody>{i.filas.map((f: Fila, n) => <tr key={n}>{i.columnas.map((c) => <td key={c.clave} className={derecha(c.formato)}>{mostrar(f[c.clave], c.clave === "valor" && f.formato ? (f.formato as Formato) : c.formato)}</td>)}</tr>)}</tbody>
        {Object.keys(t).length > 0 && <tfoot><tr className="font-bold">{i.columnas.map((c, n) => <td key={c.clave} className={derecha(c.formato)}>{n === 0 ? `Total (${i.filas.length})` : c.sumar ? mostrar(t[c.clave], c.formato) : ""}</td>)}</tr></tfoot>}
      </table>
    </div>
  );
}
