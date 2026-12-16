import { ListaTerceros } from "@/components/lista-terceros";
import type { Busqueda } from "@/lib/datos";
export const metadata = { title: "Proveedores" };
export default function Proveedores({ searchParams }: { searchParams: Busqueda }) {
  return <ListaTerceros tabla="proveedores" titulo="Proveedores" nuevo="Nuevo proveedor" searchParams={searchParams} />;
}
