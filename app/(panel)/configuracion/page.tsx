import { BotonAccion, FormularioCampos } from "@/components/formulario";
import { Aviso, Pagina, Panel } from "@/components/ui";
import { guardarTipoImpuesto } from "@/lib/acciones/finanzas";
import { cambiarMiClave, crearUsuario, desconectarGoogle, editarUsuario, guardarConfiguracion } from "@/lib/acciones/sistema";
import type { Campo } from "@/lib/campos";
import { CAMPOS_CONFIGURACION } from "@/lib/campos-sistema";
import { type Busqueda, filas, obtenerConfiguracion, texto } from "@/lib/datos";
import { MODOS, ROLES } from "@/lib/etiquetas";
import { estadoConexion } from "@/lib/google/sincronizar";
import { obtenerPerfil, puede } from "@/lib/sesion";
import { crearCliente } from "@/lib/supabase/servidor";
import type { Perfil } from "@/lib/tipos";
import { tiposImpuesto } from "@/lib/tipos-impuesto";

export const metadata = { title: "Configuración" };

const RESULTADO: Record<string, ["verde" | "rojo", string]> = {
  ok: ["verde", "Google Calendar quedó conectado. Los recordatorios se están enviando."],
  estado: ["rojo", "La solicitud venció. Intenta conectar de nuevo."], cancelado: ["rojo", "No se dio el permiso en Google."],
  permiso: ["rojo", "Falta el permiso de calendario. Conecta de nuevo y deja marcada esa casilla."], error: ["rojo", "Google no completó la conexión. Revisa las credenciales y la URL de redirección."],
};
const CAMPOS_TIPO: Campo[] = [{ nombre: "nombre", etiqueta: "Impuesto", tipo: "texto", requerido: true }, { nombre: "modo", etiqueta: "Forma de cálculo", tipo: "seleccion", opciones: MODOS }, { nombre: "tarifa", etiqueta: "Tarifa", tipo: "numero", requerido: true }];
const CLAVE = { tipo: "texto", requerido: true, ayuda: "Mínimo 10 caracteres" } as const;

const Desplegado = ({ titulo, detalle, children }: { titulo: string; detalle: string; children: React.ReactNode }) => (
  <details className="border-b border-borde py-3"><summary className="flex items-baseline justify-between gap-4"><span className="enlace">{titulo}</span><span className="text-sm text-gris">{detalle}</span></summary><div className="py-4">{children}</div></details>
);

export default async function Configuracion({ searchParams }: { searchParams: Busqueda }) {
  const perfil = await obtenerPerfil();
  const [admin, finanzas] = [puede(perfil, "admin"), puede(perfil, "finanzas")];
  const db = await crearCliente();
  const [config, tipos, usuarios, google] = await Promise.all([
    obtenerConfiguracion(), tiposImpuesto(), admin ? filas<Perfil>(db.from("perfiles").select("id, nombre, email, rol, activo").order("nombre")) : [], admin ? estadoConexion() : null]);
  const resultado = RESULTADO[texto((await searchParams).google)];
  return (
    <Pagina titulo="Configuración">
      {resultado && <Aviso tono={resultado[0]}>{resultado[1]}</Aviso>}
      {admin && google && (
        <Panel titulo="Google Calendar" id="google">
          {google.error && <div className="mb-4"><Aviso tono="rojo">{google.error}</Aviso></div>}
          <p className="mb-4 max-w-prose">{google.modo === "servicio" ? "Conectado con la cuenta de servicio definida en el servidor." : google.conectado ? "Conectado. Cada recordatorio crea un evento a las 8:00 a. m. del día anterior." : google.puedeConectar ? "Conecta la cuenta de Google de la empresa para recibir los recordatorios en su calendario." : "Faltan las credenciales de Google en el servidor. La guía del proyecto explica cómo crearlas."}</p>
          <div className="flex flex-wrap gap-2">
            {/* A plain link on purpose: this address leaves the app and goes to Google. */}
            {google.puedeConectar && <a className={`btn ${google.conectado ? "" : "btn-primario"}`} href="/api/google/conectar">{google.conectado ? "Conectar otra cuenta" : "Conectar Google Calendar"}</a>}
            {google.modo === "oauth" && google.conectado && <BotonAccion accion={desconectarGoogle} confirmar="¿Dejar de enviar recordatorios a Google?">Desconectar</BotonAccion>}
          </div>
        </Panel>
      )}
      {admin && <Panel titulo="Empresa y reglas"><FormularioCampos accion={guardarConfiguracion} campos={CAMPOS_CONFIGURACION} valores={config} enviar="Guardar datos" /></Panel>}
      {finanzas && (
        <Panel titulo="Impuestos y tarifas">
          <p className="mb-3 max-w-prose text-gris">Las tarifas empiezan en cero. Confírmalas con tu contador según el Estatuto Tributario de Pasto y el régimen de la empresa. Cambiarlas no modifica las liquidaciones ya hechas.</p>
          {tipos.map((t) => <Desplegado key={t.id} titulo={t.nombre} detalle={t.tarifa ? `${t.tarifa.toLocaleString("es-CO")}, ${MODOS[t.modo].toLowerCase()}` : "Tarifa por confirmar"}><FormularioCampos accion={guardarTipoImpuesto.bind(null, t.id)} campos={CAMPOS_TIPO} valores={t} /></Desplegado>)}
          <Desplegado titulo="Agregar impuesto" detalle=""><FormularioCampos limpiar accion={guardarTipoImpuesto.bind(null, null)} campos={CAMPOS_TIPO} enviar="Agregar impuesto" /></Desplegado>
        </Panel>
      )}
      {admin && (
        <Panel titulo="Usuarios">
          {usuarios.map((u) => (
            <Desplegado key={u.id} titulo={u.nombre || u.email} detalle={`${ROLES[u.rol]}${u.activo ? "" : ", inactivo"}`}>
              <p className="mb-3 text-gris">{u.email}</p>
              <FormularioCampos accion={editarUsuario.bind(null, u.id)} valores={u} campos={[{ nombre: "nombre", etiqueta: "Nombre", tipo: "texto", requerido: true }, { nombre: "rol", etiqueta: "Rol", tipo: "seleccion", opciones: ROLES }, { nombre: "clave", etiqueta: "Contraseña nueva", tipo: "texto", ayuda: "Solo si la olvidó" }, { nombre: "activo", etiqueta: "Puede ingresar", tipo: "casilla" }]} />
            </Desplegado>
          ))}
          <Desplegado titulo="Crear usuario" detalle=""><FormularioCampos limpiar accion={crearUsuario} enviar="Crear usuario" campos={[{ nombre: "nombre", etiqueta: "Nombre", tipo: "texto", requerido: true }, { nombre: "correo", etiqueta: "Correo", tipo: "correo", requerido: true }, { nombre: "rol", etiqueta: "Rol", tipo: "seleccion", opciones: ROLES, inicial: "operador" }, { nombre: "clave", etiqueta: "Contraseña inicial", ...CLAVE }]} /></Desplegado>
        </Panel>
      )}
      <Panel titulo="Mi contraseña"><FormularioCampos limpiar accion={cambiarMiClave} enviar="Cambiar contraseña" campos={[{ nombre: "actual", etiqueta: "Contraseña actual", tipo: "clave", requerido: true }, { nombre: "nueva", etiqueta: "Contraseña nueva", ...CLAVE, tipo: "clave" }]} /></Panel>
    </Pagina>
  );
}
