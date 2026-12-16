// Dates travel as "YYYY-MM-DD" text. They are calendar days, not instants, so they are never
// passed through a local-time Date, which would shift them by one day depending on the server.

const COP = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const NUM = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const CORTA = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const LARGA = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const MES = new Intl.DateTimeFormat("es-CO", { month: "short", timeZone: "UTC" });

export const pesos = (v: number) => COP.format(v).replace(/ /g, " ");
export const numero = (v: number) => NUM.format(v);

const aFecha = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const fecha = (iso: string | null | undefined) => (iso ? CORTA.format(aFecha(iso)) : "Sin fecha");
export const fechaLarga = (iso: string) => LARGA.format(aFecha(iso));
export const mesCorto = (iso: string) => MES.format(aFecha(iso)).replace(".", "");

/** Today in Pasto, whatever the server's time zone is. */
export const hoy = (ahora = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(ahora);

export function sumarDias(iso: string, dias: number) {
  const d = aFecha(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Adds months the way PostgreSQL does: Jan 31 + 1 month = Feb 28. */
export function sumarMeses(iso: string, meses: number) {
  const [a, m, d] = iso.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m - 1 + meses + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + meses, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

export const diasEntre = (desde: string, hasta: string) => Math.round((aFecha(hasta).getTime() - aFecha(desde).getTime()) / 86_400_000);

/** "hoy", "mañana", "en 5 días", "hace 3 días" */
export function cercania(iso: string, base = hoy()) {
  const d = diasEntre(base, iso);
  if (d === 0) return "hoy";
  if (d === 1) return "mañana";
  if (d === -1) return "ayer";
  return d > 0 ? `en ${d} días` : `hace ${-d} días`;
}
