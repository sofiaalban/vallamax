import type { EstadoValla, Valla } from "@/lib/tipos";

const TABLERO: Record<EstadoValla, { fondo: string; tinta: string; borde: string; trazo?: string }> = {
  alquilada: { fondo: "#3d3f94", tinta: "#fff114", borde: "#2c2d70" },
  reservada: { fondo: "#fff114", tinta: "#1c1d36", borde: "#3d3f94" },
  disponible: { fondo: "#ffffff", tinta: "#0a5c3b", borde: "#0a5c3b", trazo: "5 4" }, // empty frame = space to sell
  mantenimiento: { fondo: "url(#obra)", tinta: "#1c1d36", borde: "#8a7000" },
  inactiva: { fondo: "#e1e2ec", tinta: "#585a73", borde: "#9b9db3" },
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
      <defs><pattern id="obra" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#ffffff" /><rect width="6" height="12" fill="#fff114" /></pattern></defs>
      {v.tipo_estructura !== "mural" && postes.map((x) => <rect key={x} x={x - (postes.length === 1 ? 4 : 2)} y={y + alto} width={postes.length === 1 ? 8 : 4} height={34} fill="#7b7d94" />)}
      {v.iluminada && [0.3, 0.7].map((p) => <path key={p} d={`M${W * p} ${y} v-7 h6`} stroke="#7b7d94" strokeWidth="2" fill="none" />)}
      <rect x={6} y={y} width={ancho} height={alto} rx={2} fill={t.fondo} stroke={t.borde} strokeWidth={2} strokeDasharray={t.trazo} />
      {v.estado === "mantenimiento" && <rect x={W / 2 - v.codigo.length * 4.6 - 4} y={y + alto / 2 - 10} width={v.codigo.length * 9.2 + 8} height={20} fill="#fff" rx={2} />}
      <text x={W / 2} y={y + alto / 2 + 5.5} textAnchor="middle" fontSize={14} fontWeight={700} fill={t.tinta}>{v.codigo}</text>
    </svg>
  );
}
