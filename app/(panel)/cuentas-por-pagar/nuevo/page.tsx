import { NuevaEntidad } from "@/components/nueva-entidad";
import type { Busqueda } from "@/lib/datos";

export default function Nuevo({ searchParams }: { searchParams: Busqueda }) {
  return <NuevaEntidad clave="cuentas-por-pagar" searchParams={searchParams} />;
}
