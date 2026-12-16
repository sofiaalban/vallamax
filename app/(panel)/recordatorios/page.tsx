import Link from "next/link";
import { BotonAccion, FormularioCampos } from "@/components/formulario";
import { Aviso, Desplegable, Filtros, Insignia, Pagina, Panel, Tabla } from "@/components/ui";
import { cambiarRecordatorio, crearRecordatorio, sincronizarAhora } from "@/lib/acciones/sistema";
import { CAMPOS_RECORDATORIO } from "@/lib/campos-sistema";
import { type Busqueda, filas, texto } from "@/lib/datos";
import { RECORDATORIOS } from "@/lib/etiquetas";
import { cercania, fecha, hoy, sumarDias } from "@/lib/formato";
import { estadoConexion, MAX_INTENTOS } from "@/lib/google/sincronizar";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Recordatorio } from "@/lib/tipos";

export const metadata = { title: "Recordatorios" };
export const maxDuration = 60; // "Sincronizar ahora" sends up to 40 events

function EstadoGoogle({ r, hoyIso }: { r: Recordatorio; hoyIso: string }) {
  if (r.sync_estado === "error") {
    return <span><Insignia tono="rojo" texto={r.sync_intentos >= MAX_INTENTOS ? "Falló" : "Se reintentará"} /><span className="mt-1 block max-w-64 text-sm text-gris">{r.sync_error}</span></span>;
  }
  if (r.sync_estado === "pendiente") return <Insignia tono="amarillo" texto="Por sincronizar" />;
  if (r.google_event_id) return <Insignia tono="verde" texto="En el calendario" />;
  return <Insignia tono="gris" texto={r.fecha_objetivo < hoyIso ? "Ya pasó" : "Sin evento"} />;
}

function Lista({ filas, vacio, hoyIso }: { filas: Recordatorio[]; vacio: string; hoyIso: string }) {
  return (
    <Tabla filas={filas} vacio={vacio} columnas={[
      { titulo: "Qué hacer", celda: (r) => <span>{r.enlace && r.enlace !== "/" ? <Link className="enlace" href={r.enlace}>{r.titulo}</Link> : <strong>{r.titulo}</strong>}<span className="block text-base text-gris">{r.notas}</span></span> },
      { titulo: "Tipo", celda: (r) => RECORDATORIOS[r.tipo] },
      { titulo: "Fecha límite", celda: (r) => <span className="whitespace-nowrap">{fecha(r.fecha_objetivo)}<span className="block text-sm text-gris">{cercania(r.fecha_objetivo, hoyIso)}</span></span> },
      { titulo: "Aviso", celda: (r) => <span className="whitespace-nowrap">{fecha(r.fecha_aviso)}</span> },
      { titulo: "Google Calendar", celda: (r) => <EstadoGoogle r={r} hoyIso={hoyIso} /> },
      { titulo: "Opciones", der: true, celda: (r) => <BotonAccion accion={cambiarRecordatorio.bind(null, r.id, "hecho")} clase="btn btn-corto">Hecho</BotonAccion> },
    ]} />
  );
}

export default async function Recordatorios({ searchParams }: { searchParams: Busqueda }) {
  const perfil = await obtenerPerfil();
  const tipo = texto((await searchParams).tipo);
  const db = await crearCliente();
  const { error } = await db.rpc("refrescar_recordatorios"); // so the list never depends on the daily job
  if (error) throw new Error(error.message);
  const [dia, conexion] = [hoy(), await estadoConexion()];
  let consulta = db.from("recordatorios").select("*").eq("estado", "pendiente").order("fecha_objetivo").order("id").limit(300);
  if (tipo in RECORDATORIOS) consulta = consulta.eq("tipo", tipo);
  const lista = await filas<Recordatorio>(consulta);
  const [manana, mes] = [sumarDias(dia, 1), sumarDias(dia, 30)];
  const grupo = (f: (r: Recordatorio) => boolean) => lista.filter(f);
  const vencidos = grupo((r) => r.fecha_objetivo < dia);
  return (
    <Pagina titulo="Centro de recordatorios" detalle="Cada aviso sale un día antes de la fecha límite" acciones={conexion.conectado && <BotonAccion accion={sincronizarAhora}>Sincronizar ahora</BotonAccion>}>
      {conexion.error ? <Aviso tono="rojo">Google Calendar: {conexion.error} {puede(perfil, "admin") && <Link className="font-semibold underline" href="/configuracion#google">Revisar conexión</Link>}</Aviso>
        : conexion.conectado ? <Aviso tono="verde">Google Calendar conectado.{conexion.ultimaSync && ` Última sincronización: ${new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" }).format(new Date(conexion.ultimaSync))}.`}</Aviso>
        : <Aviso>Google Calendar no está conectado. Los recordatorios se ven solo aquí. {puede(perfil, "admin") && <Link className="font-semibold underline" href="/configuracion#google">Conectar</Link>}</Aviso>}
      <Desplegable titulo="Nuevo recordatorio"><Panel><FormularioCampos limpiar accion={crearRecordatorio} campos={CAMPOS_RECORDATORIO} enviar="Crear recordatorio" /></Panel></Desplegable>
      <Filtros selects={[{ nombre: "tipo", etiqueta: "Tipo", valor: tipo, opciones: RECORDATORIOS }]} />
      <Panel titulo="Vence mañana"><Lista hoyIso={dia} filas={grupo((r) => r.fecha_objetivo === manana)} vacio="Nada vence mañana." /></Panel>
      <Panel titulo="Vence hoy"><Lista hoyIso={dia} filas={grupo((r) => r.fecha_objetivo === dia)} vacio="Nada vence hoy." /></Panel>
      {vencidos.length > 0 && <Panel titulo="Atrasados"><Lista hoyIso={dia} filas={vencidos} vacio="" /></Panel>}
      <Panel titulo="Próximos 30 días"><Lista hoyIso={dia} filas={grupo((r) => r.fecha_objetivo > manana && r.fecha_objetivo <= mes)} vacio="Sin vencimientos en los próximos 30 días." /></Panel>
      <Panel titulo="Más adelante"><Lista hoyIso={dia} filas={grupo((r) => r.fecha_objetivo > mes)} vacio="Sin vencimientos posteriores." /></Panel>
    </Pagina>
  );
}
