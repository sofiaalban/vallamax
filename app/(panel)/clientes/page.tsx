import { ListaTerceros } from "@/components/lista-terceros";
import type { Busqueda } from "@/lib/datos";
export const metadata = { title: "Clientes" };
export default function Clientes({ searchParams }: { searchParams: Busqueda }) {
  return <ListaTerceros tabla="clientes" titulo="Clientes" nuevo="Nuevo cliente" searchParams={searchParams} />;
}
