import { NextResponse, type NextRequest } from "next/server";
import { ALCANCE, canjearCodigo } from "@/lib/google/calendario";
import { cifrar } from "@/lib/google/cifrado";
import { programarSync, reencolarTodo } from "@/lib/google/sincronizar";
import { exigir } from "@/lib/sesion";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  await exigir("admin");
  const volver = (resultado: string) => {
    const r = NextResponse.redirect(`${process.env.APP_URL}/configuracion?google=${resultado}`);
    r.cookies.delete({ name: "google_estado", path: "/api/google" });
    return r;
  };
  const p = request.nextUrl.searchParams;
  const esperado = request.cookies.get("google_estado")?.value;
  if (!esperado || p.get("state") !== esperado) return volver("estado");
  const codigo = p.get("code");
  if (!codigo) return volver("cancelado");
  try {
    const t = await canjearCodigo(codigo);
    // The person can untick the calendar permission on Google's screen.
    if (!t.scope?.split(" ").includes(ALCANCE) || !t.refresh_token) return volver("permiso");
    const { error } = await crearClienteAdmin().from("google_conexion")
      .update({ refresh_token_cifrado: cifrar(t.refresh_token), conectado_en: new Date().toISOString(), ultimo_error: null }).eq("id", 1);
    if (error) throw new Error(error.message);
    await reencolarTodo(); // it may be a different calendar from last time
    programarSync();
    return volver("ok");
  } catch (e) {
    console.error("[google oauth]", e);
    return volver("error");
  }
}
