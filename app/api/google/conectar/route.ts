import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { oauthConfigurado, urlAutorizacion } from "@/lib/google/calendario";
import { exigir } from "@/lib/sesion";

export async function GET() {
  await exigir("admin");
  if (!oauthConfigurado()) return NextResponse.json({ error: "Faltan las variables de Google." }, { status: 500 });
  // "state" proves that the callback answers a request started here (CSRF protection).
  const estado = randomBytes(24).toString("base64url");
  const r = NextResponse.redirect(urlAutorizacion(estado));
  r.cookies.set("google_estado", estado, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/api/google" });
  return r;
}
