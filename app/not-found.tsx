import Link from "next/link";
export default function NoEncontrado() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div><h1 className="text-3xl">Esta página no existe</h1><p className="mt-2 text-gris">El registro pudo eliminarse o el enlace está incompleto.</p><Link href="/" className="btn btn-primario mt-5">Ir al tablero</Link></div>
    </main>
  );
}
