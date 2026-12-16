import { BotonImprimir } from "@/components/boton-imprimir";
import { obtenerPerfil } from "@/lib/sesion";

export default async function LayoutImprimir({ children }: { children: React.ReactNode }) {
  await obtenerPerfil();
  return (
    <main className="px-2 py-6 print:p-0">
      <div className="no-imprimir mx-auto mb-4 flex max-w-[216mm] flex-wrap items-center justify-between gap-3"><BotonImprimir /><p className="text-sm text-gris">En la ventana de impresión, elige «Guardar como PDF».</p></div>
      <article className="hoja mx-auto max-w-[216mm] bg-white p-6 shadow-md sm:p-[16mm]">{children}</article>
    </main>
  );
}
