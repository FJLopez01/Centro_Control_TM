import { Navigate, Route } from "react-router-dom";
import { RequiereModulo, RutaProtegida } from "../../shell/RutaProtegida";
import Directorio from "./Directorio";
import ModuloLayout from "./ModuloLayout";
import SeccionEnDiseno from "./SeccionEnDiseno";

const PENDIENTES = [
  { ruta: "dashboard", titulo: "Dashboard", h1: "DASHBOARD", desc: "Indicadores del personal de CGOFP." },
  { ruta: "directorio/:id", titulo: "Perfil del colaborador", h1: "PERFIL DEL COLABORADOR", desc: "Datos personales, laborales y de organización, expediente digital, historial y comisiones." },
  { ruta: "organizacion", titulo: "Organización", h1: "ORGANIGRAMA INSTITUCIONAL", desc: "Estructura jerárquica de CGOFP: direcciones, gerencias, subgerencias, puestos y ocupación." },
  { ruta: "movimientos", titulo: "Movimientos", h1: "HISTORIAL DE MOVIMIENTOS DE PERSONAL", desc: "Registro y seguimiento de cambios administrativos y organizacionales de los colaboradores de CGOFP." },
  { ruta: "comisionados", titulo: "Comisionados", h1: "COMISIONADOS", desc: "Personal comisionado con nosotros y personal comisionado en otras coordinaciones." },
  { ruta: "reportes", titulo: "Reportes", h1: "REPORTES", desc: "Consulta y generación de reportes administrativos y estadísticos." },
  { ruta: "auditoria", titulo: "Auditoría", h1: "AUDITORÍA", desc: "Historial de acciones y modificaciones realizadas en el sistema.", admin: true },
  { ruta: "administracion", titulo: "Administración", h1: "ADMINISTRACIÓN", desc: "Configuración del módulo, catálogos, permisos y parámetros del sistema.", admin: true },
];

/** Rutas del Módulo 01 · Colaboradores (marco propio, fuera del contenedor general). */
export const rutasColaboradores = (
  <Route
    path="/colaboradores"
    element={
      <RutaProtegida>
        <RequiereModulo modulo="colaboradores">
          <ModuloLayout />
        </RequiereModulo>
      </RutaProtegida>
    }
  >
    <Route index element={<Navigate to="directorio" replace />} />
    <Route path="directorio" element={<Directorio />} />
    {PENDIENTES.map((p) => (
      <Route key={p.ruta} path={p.ruta} element={<SeccionEnDiseno titulo={p.titulo} h1={p.h1} descripcion={p.desc} soloAdmin={p.admin} />} />
    ))}
  </Route>
);
