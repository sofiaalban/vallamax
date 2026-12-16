import Link from "next/link";
import { type Busqueda, busqueda, paginar, texto } from "@/lib/datos";
import { CATEGORIAS } from "@/lib/etiquetas";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Tercero } from "@/lib/tipos";
import { Filtros, Insignia, Pagina, Paginacion, Panel, Tabla } from "./ui";

/** Customers and suppliers have the same list; only the table changes. */
export async function ListaTerceros({ tabla, titulo, nuevo, searchParams }: { tabla: "clientes" | "proveedores"; titulo: string; nuevo: string; searchParams: Busqueda }) {
  const p = await searchParams;
  const [q, categoria, estado] = [texto(p.q), texto(p.categoria), texto(p.estado)];
  const pagina = Math.max(1, Number(texto(p.p)) || 1);
  const db = await crearCliente();
  let consulta = db.from(tabla).select("*", { count: "exact" }).order("nombre").order("id");
  if (q) consulta = consulta.or(busqueda(q, ["nombre", "documento", "contacto", "telefono", "correo", "ciudad"]));
  if (categoria in CATEGORIAS) consulta = consulta.eq("categoria", categoria);
  if (estado) consulta = consulta.eq("activo", estado === "activo");
  const { filas, total } = await paginar<Tercero>(consulta, pagina);
  return (
    <Pagina titulo={titulo} acciones={<Link href={`/${tabla}/nuevo`} className="btn btn-primario">{nuevo}</Link>}>
      <Panel>
        <Filtros q={q} placeholder="Nombre, NIT, contacto, teléfono o ciudad" selects={[
          { nombre: "categoria", etiqueta: "Categoría", valor: categoria, opciones: CATEGORIAS },
          { nombre: "estado", etiqueta: "Estado", valor: estado, opciones: { activo: "Activo", inactivo: "Inactivo" } }]} />
        <Tabla filas={filas} vacio={q || categoria || estado ? "Nada coincide con ese filtro." : "Todavía no hay registros. Crea el primero para empezar."} columnas={[
          { titulo: "Nombre", celda: (f) => <Link href={`/${tabla}/${f.id}`} className="enlace">{f.nombre}</Link> },
          { titulo: "NIT o documento", celda: (f) => f.documento },
          { titulo: "Categoría", celda: (f) => CATEGORIAS[f.categoria] },
          { titulo: "Contacto", celda: (f) => f.contacto || f.telefono ? <span>{f.contacto}{f.contacto && f.telefono && <br />}{f.telefono && <a href={`tel:${f.telefono}`} className="text-gris">{f.telefono}</a>}</span> : "" },
          { titulo: "Ciudad", celda: (f) => f.ciudad },
          { titulo: "Estado", celda: (f) => <Insignia estado={f.activo ? "activo" : "inactivo"} /> },
        ]} />
        <Paginacion pagina={pagina} total={total} parametros={{ q, categoria, estado }} />
      </Panel>
    </Pagina>
  );
}
