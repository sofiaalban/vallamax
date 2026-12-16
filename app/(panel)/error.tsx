"use client";
export default function ErrorPanel({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="rounded-lg border border-borde bg-white p-6">
      <h1 className="text-2xl">No se pudo cargar esta página</h1>
      <p className="mt-2 text-gris">Revisa tu conexión e intenta de nuevo. Si sigue igual, comparte este código con soporte: {error.digest ?? "sin código"}</p>
      <button className="btn btn-primario mt-4" onClick={reset}>Intentar de nuevo</button>
    </div>
  );
}
