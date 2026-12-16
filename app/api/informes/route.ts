import type { NextRequest } from "next/server";
import { aCsv } from "@/lib/csv";
import { generarInforme, leerFiltros } from "@/lib/informes";
import { obtenerPerfil } from "@/lib/sesion";

export async function GET(request: NextRequest) {
  await obtenerPerfil();
  const filtros = leerFiltros(Object.fromEntries(request.nextUrl.searchParams));
  const informe = await generarInforme(filtros);
  return new Response(aCsv(informe), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="vallamax-${filtros.tipo}-${filtros.desde}-${filtros.hasta}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
