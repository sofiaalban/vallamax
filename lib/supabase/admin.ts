import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Client with the secret key: it BYPASSES RLS. Only for work without a user (daily job, Google
 * sync) and for creating accounts, always after checking the caller's role.
 */
export function crearClienteAdmin() {
  const clave = process.env.SUPABASE_SECRET_KEY;
  if (!clave) throw new Error("Falta SUPABASE_SECRET_KEY");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, clave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
