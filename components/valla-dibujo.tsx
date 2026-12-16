import type { EstadoValla, Valla } from "@/lib/tipos";

const TABLERO: Record<EstadoValla, { fondo: string; tinta: string; borde: string; trazo?: string }> = {
  alquilada: { fondo: "#0b5d3f", tinta: "#ffffff", borde: "#084731" },
  reservada: { fondo: "#f6b900", tinta: "#1f2a26", borde: "#b98b00" },
  disponible: { fondo: "#ffffff", tinta: "#1d4f8c", borde: "#1d4f8c", trazo: "5 4" }, // empty frame = space to sell
  mantenimiento: { fondo: "url(#obra)", tinta: "#1f2a26", borde: "#b98b00" },
  inactiva: { fondo: "#dfe5e2", tinta: "#56635d", borde: "#9aa5a0" },
};

/** Each billboard drawn at its real proportions, standing on the road. Scale is shared, so sizes compare. */
export function VallaDibujo({ valla: v, escala = 11 }: { valla: Pick<Valla, "codigo" | "ancho_m" | "alto_m" | "estado" | "iluminada" | "tipo_estructura">; escala?: number }) {
  const ancho = Math.min(Math.max(v.ancho_m * escala, 46), 170);
  const alto = Math.min(Math.max(v.alto_m * escala, 24), 80);
  const t = TABLERO[v.estado];
  const W = ancho + 12, H = 122, y = H - 34 - alto;
  const postes = v.tipo_estructura === "tubular" ? [W / 2] : [W * 0.25, W * 0.75];
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="block shrink-0">
      <defs><pattern id="obra" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#fdf0c8" /><rect width="6" height="12" fill="#f6b900" /></pattern></defs>
      {v.tipo_estructura !== "mural" && postes.map((x) => <rect key={x} x={x - (postes.length === 1 ? 4 : 2)} y={y + alto} width={postes.length === 1 ? 8 : 4} height={34} fill="#56635d" />)}
      {v.iluminada && [0.3, 0.7].map((p) => <path key={p} d={`M${W * p} ${y} v-7 h6`} stroke="#56635d" strokeWidth="2" fill="none" />)}
      <rect x={6} y={y} width={ancho} height={alto} rx={2} fill={t.fondo} stroke={t.borde} strokeWidth={2} strokeDasharray={t.trazo} />
      {v.estado === "mantenimiento" && <rect x={W / 2 - v.codigo.length * 4.6 - 4} y={y + alto / 2 - 10} width={v.codigo.length * 9.2 + 8} height={20} fill="#fff" rx={2} />}
      <text x={W / 2} y={y + alto / 2 + 5.5} textAnchor="middle" fontSize={14} fontWeight={700} fill={t.tinta}>{v.codigo}</text>
    </svg>
  );
}
