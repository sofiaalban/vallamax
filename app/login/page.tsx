import type { Metadata } from "next";
import { Formulario } from "@/components/formulario";
import { Logo } from "@/components/logo";
import { ingresar, salir } from "@/lib/acciones/sistema";
import { type Busqueda, texto } from "@/lib/datos";

export const metadata: Metadata = { title: "Ingresar" };

export default async function Login({ searchParams }: { searchParams: Busqueda }) {
  const inactivo = texto((await searchParams).motivo) === "inactivo";
  return (
    <main className="grid min-h-dvh place-items-center bg-via p-4">
      <div className="w-full max-w-md">
        {/* The form is the billboard. */}
        <div className="rounded-lg border-4 border-linea bg-white p-6 sm:p-8">
          <h1><Logo clase="w-full" /></h1>
          <p className="mt-2 mb-6 text-center text-gris">Vallas, clientes y pagos en un solo lugar</p>
          {inactivo ? (
            <form action={salir}>
              <p className="mb-4">Tu usuario todavía no está activo. Pide a un administrador que lo active.</p>
              <button className="btn">Usar otra cuenta</button>
            </form>
          ) : (
            <Formulario accion={ingresar} enviar="Ingresar">
              <label className="block"><span className="etiqueta">Correo</span><input className="entrada" name="correo" type="email" autoComplete="username" required /></label>
              <label className="mt-4 block"><span className="etiqueta">Contraseña</span><input className="entrada" name="clave" type="password" autoComplete="current-password" required /></label>
            </Formulario>
          )}
        </div>
        <div aria-hidden="true" className="flex h-20 justify-around px-16"><span className="w-3 bg-white/80" /><span className="w-3 bg-white/80" /></div>
      </div>
    </main>
  );
}
