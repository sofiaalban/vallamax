import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { sincronizar } from "@/lib/google/sincronizar";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

// Vercel calls this every day (see vercel.json) with "Authorization: Bearer <CRON_SECRET>".
export async function GET(request: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  const recibido = Buffer.from(request.headers.get("authorization") ?? "");
  const esperado = Buffer.from(`Bearer ${secreto}`);
  if (!secreto || recibido.length !== esperado.length || !timingSafeEqual(recibido, esperado)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const { error } = await crearClienteAdmin().rpc("refrescar_recordatorios");
  if (error) {
    console.error("[cron]", error);
    return NextResponse.json({ error: "No se pudieron actualizar los recordatorios" }, { status: 500 });
  }
  const r = await sincronizar(100);
  return NextResponse.json(r, { status: r.estado === "error_conexion" ? 502 : 200 });
}
