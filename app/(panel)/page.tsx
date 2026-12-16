import Link from "next/link";
import { GraficoMeses } from "@/components/grafico-meses";
import { TablaCuentas } from "@/components/listas";
import { Aviso, Insignia, Pagina, Panel, Tabla } from "@/components/ui";
import { VallaDibujo } from "@/components/valla-dibujo";
import { filas } from "@/lib/datos";
import { ESTADOS, RECORDATORIOS } from "@/lib/etiquetas";
import { cercania, fecha, fechaLarga, hoy, pesos, sumarDias } from "@/lib/formato";
import { obtenerPerfil } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { CarteraCliente, CuentaPorPagar, EstadoValla, Pago, Recordatorio, Valla } from "@/lib/tipos";

interface Resumen { por_cobrar: number; cobro_vencido: number; mora_maxima: number; por_pagar: number; pago_vencido: number; impuestos: number; canon_activo: number; vallas: Partial<Record<EstadoValla, number>> }
interface Rendimiento { valla_id: string; codigo: string; nombre: string; ocupacion_pct: number; facturado: number }

function Cifra({ titulo, valor, nota, alerta, href }: { titulo: string; valor: string; nota: string; alerta?: boolean; href: string }) {
  return (
    <Link href={href} className="block min-w-0 bg-white p-4 hover:bg-verde-suave/40 sm:p-5">
      <span className="text-gris">{titulo}</span>
      <span className="cifra mt-1 block text-2xl leading-tight font-bold xl:text-3xl">{valor}</span>
      <span className={`block text-sm ${alerta ? "font-semibold text-rojo-tinta" : "text-gris"}`}>{nota}</span>
    </Link>
  );
}

export default async function Tablero() {
  const [, db, dia] = [await obtenerPerfil(), await crearCliente(), hoy()];
  const anio = dia.slice(0, 4);
  const [{ data, error }, serie, vallas, cartera, cuentas, pagos, proximos, rendimiento] = await Promise.all([
    db.rpc("tablero"),
    filas<{ mes: string; facturado: number; recaudado: number }>(db.rpc("serie_mensual", { p_meses: 6 })),
    filas<Valla>(db.from("v_vallas").select("*").neq("estado", "inactiva").order("codigo").limit(60)),
    filas<CarteraCliente>(db.from("v_cartera_clientes").select("*").order("dias_mora", { ascending: false }).order("saldo", { ascending: false }).limit(8)),
    filas<CuentaPorPagar>(db.from("v_cuentas_por_pagar").select("*").neq("estado", "pagada").order("fecha_vencimiento").limit(6)),
    filas<Pago & { proveedor: string; concepto: string }>(db.from("v_pagos_proveedores").select("*").order("fecha", { ascending: false }).limit(5)),
    filas<Recordatorio>(db.from("recordatorios").select("*").eq("estado", "pendiente").lte("fecha_objetivo", sumarDias(dia, 30)).order("fecha_objetivo").limit(8)),
    filas<Rendimiento>(db.rpc("rendimiento_vallas", { p_desde: `${anio}-01-01`, p_hasta: `${anio}-12-31` })),
  ]);
  if (error) throw new Error(error.message);
  const r = data as Resumen;
  const n = (e: EstadoValla) => r.vallas[e] ?? 0;
  const operables = n("alquilada") + n("disponible") + n("reservada") + n("mantenimiento");
  const ocupacion = operables ? Math.round((n("alquilada") / operables) * 100) : 0;
  const manana = proximos.filter((p) => p.fecha_objetivo === sumarDias(dia, 1)).length;
  const mejores = [...rendimiento].sort((a, b) => b.facturado - a.facturado).slice(0, 6).map((x) => ({ ...x, id: x.valla_id }));

  return (
    <Pagina titulo="Tablero" detalle={<span className="first-letter:uppercase">{fechaLarga(dia)}</span>}>
      {manana > 0 && <Aviso><Link href="/recordatorios" className="font-semibold underline">{manana === 1 ? "Mañana vence 1 compromiso" : `Mañana vencen ${manana} compromisos`}</Link></Aviso>}

      {/* Occupancy read as a street: every billboard of the company, standing in a row. */}
      <section className="rounded-lg border border-borde bg-white pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 px-4 sm:px-5">
          <h2 className="text-xl">{operables ? `${n("alquilada")} de ${operables} vallas alquiladas, ocupación del ${ocupacion} %` : "Aún no hay vallas en operación"}</h2>
          <p className="cifra text-gris">{pesos(r.canon_activo)} al mes en canon activo</p>
        </div>
        {vallas.length ? (
          <>
            <ul className="mt-2 flex items-end gap-3 overflow-x-auto px-4 sm:px-5" aria-label="Vallas por estado">
              {vallas.map((v) => (
                <li key={v.id} className="relative shrink-0">
                  <Link href={`/vallas/${v.id}`} className="block" title={`${v.nombre}: ${ESTADOS[v.estado][0]}${v.cliente ? `, ${v.cliente}` : ""}`}>
                    <span className="sr-only">{v.codigo}, {v.nombre}: {ESTADOS[v.estado][0]}</span><VallaDibujo valla={v} escala={9} />
                  </Link>
                </li>
              ))}
            </ul>
            <div aria-hidden="true" className="h-7 bg-asfalto pt-3"><div className="h-1 bg-[repeating-linear-gradient(90deg,var(--color-linea)_0_28px,transparent_28px_48px)]" /></div>
            <ul className="flex flex-wrap gap-2 p-4 sm:px-5">
              {(["alquilada", "disponible", "reservada", "mantenimiento"] as const).map((e) => <li key={e}><Link href={`/vallas?estado=${e}`}><Insignia estado={e} texto={`${ESTADOS[e][0]}: ${n(e)}`} /></Link></li>)}
              {vallas.some((v) => v.por_vencer) && <li><Link href="/contratos?estado=por_vencer"><Insignia tono="rojo" texto={`Por vencer: ${vallas.filter((v) => v.por_vencer).length}`} /></Link></li>}
            </ul>
          </>
        ) : <p className="p-5 text-gris">Registra tus vallas para ver aquí cuáles están alquiladas y cuáles puedes vender. <Link className="enlace" href="/vallas">Ir a vallas</Link></p>}
      </section>

      <section aria-label="Dinero" className="grid gap-px overflow-hidden rounded-lg border border-borde bg-borde sm:grid-cols-3">
        <Cifra titulo="Por cobrar" valor={pesos(r.por_cobrar)} href="/facturas" alerta={r.cobro_vencido > 0} nota={r.cobro_vencido ? `${pesos(r.cobro_vencido)} en mora, hasta ${r.mora_maxima} días` : "Sin facturas en mora"} />
        <Cifra titulo="Por pagar a proveedores" valor={pesos(r.por_pagar)} href="/cuentas-por-pagar" alerta={r.pago_vencido > 0} nota={r.pago_vencido ? `${pesos(r.pago_vencido)} ya venció` : "Nada vencido"} />
        <Cifra titulo="Impuestos por pagar" valor={pesos(r.impuestos)} href="/impuestos" nota="Calculados y pendientes" />
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel titulo="Facturado y recaudado"><GraficoMeses datos={serie} /></Panel>
        <Panel titulo="Próximos vencimientos" accion={<Link className="enlace" href="/recordatorios">Ver todos</Link>}>
          {proximos.length ? (
            <ul className="divide-y divide-borde">
              {proximos.map((p) => (
                <li key={p.id} className="flex justify-between gap-4 py-2.5">
                  <div className="min-w-0"><Link href={p.enlace || "/recordatorios"} className="font-semibold">{p.titulo}</Link><p className="text-sm text-gris">{RECORDATORIOS[p.tipo]}</p></div>
                  <p className={`shrink-0 text-right ${p.fecha_objetivo <= dia ? "font-semibold text-rojo-tinta" : ""}`}>{cercania(p.fecha_objetivo, dia)}<span className="block text-sm font-normal text-gris">{fecha(p.fecha_objetivo)}</span></p>
                </li>
              ))}
            </ul>
          ) : <p className="text-gris">Nada vence en los próximos 30 días.</p>}
        </Panel>
      </div>

      <Panel titulo="Cartera por cliente" accion={<Link className="enlace" href="/informes?tipo=cartera">Ver informe</Link>}>
        <Tabla filas={cartera.map((c) => ({ ...c, id: c.cliente_id }))} vacio="Ningún cliente tiene saldo pendiente." columnas={[
          { titulo: "Cliente", celda: (c) => <Link className="enlace" href={`/clientes/${c.id}`}>{c.cliente}</Link> }, { titulo: "Facturas", der: true, celda: (c) => c.facturas },
          { titulo: "Al día", der: true, celda: (c) => pesos(c.al_dia) }, { titulo: "En mora", der: true, celda: (c) => pesos(c.saldo - c.al_dia) },
          { titulo: "Días de mora", der: true, celda: (c) => (c.dias_mora ? <span className="font-semibold text-rojo-tinta">{c.dias_mora}</span> : 0) }, { titulo: "Saldo", der: true, celda: (c) => <strong>{pesos(c.saldo)}</strong> }]} />
      </Panel>
      <Panel titulo="Próximos pagos a proveedores"><TablaCuentas filas={cuentas} vacio="No hay obligaciones pendientes." /></Panel>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel titulo="Últimos pagos hechos">
          <Tabla filas={pagos} vacio="Aún no hay pagos registrados." columnas={[{ titulo: "Proveedor", celda: (p) => <span>{p.proveedor}<span className="block text-sm text-gris">{p.concepto}</span></span> }, { titulo: "Fecha", celda: (p) => fecha(p.fecha) }, { titulo: "Valor", der: true, celda: (p) => pesos(p.valor) }]} />
        </Panel>
        <Panel titulo={`Vallas que más facturan en ${anio}`} accion={<Link className="enlace" href="/informes?tipo=vallas">Ver informe</Link>}>
          <Tabla filas={mejores} vacio="Sin vallas registradas." columnas={[{ titulo: "Valla", celda: (v) => <span><Link className="enlace" href={`/vallas/${v.id}`}>{v.codigo}</Link> {v.nombre}</span> }, { titulo: "Ocupación", der: true, celda: (v) => `${v.ocupacion_pct.toLocaleString("es-CO")} %` }, { titulo: "Facturado sin IVA", der: true, celda: (v) => pesos(v.facturado) }]} />
        </Panel>
      </div>
    </Pagina>
  );
}
