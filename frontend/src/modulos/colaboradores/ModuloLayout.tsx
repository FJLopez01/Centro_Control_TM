import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { CLAVE_YO, cerrarSesion, useYo } from "../../api/auth";
import {
  IcoAbajo,
  IcoAdministracion,
  IcoAtras,
  IcoAuditoria,
  IcoCandado,
  IcoColaboradores,
  IcoComisionados,
  IcoDashboard,
  IcoMovimientos,
  IcoOrganizacion,
  IcoReportes,
  IcoUsuarios,
} from "./iconos";
import "./m01.css";

type Seccion = { ruta: string; etiqueta: string; icono: ComponentType<{ tam?: number }> };

export const SECCIONES: Seccion[] = [
  { ruta: "dashboard", etiqueta: "DASHBOARD", icono: IcoDashboard },
  { ruta: "directorio", etiqueta: "COLABORADORES", icono: IcoColaboradores },
  { ruta: "organizacion", etiqueta: "ORGANIZACIÓN", icono: IcoOrganizacion },
  { ruta: "movimientos", etiqueta: "MOVIMIENTOS", icono: IcoMovimientos },
  { ruta: "comisionados", etiqueta: "COMISIONADOS", icono: IcoComisionados },
  { ruta: "reportes", etiqueta: "REPORTES", icono: IcoReportes },
];

export const SECCIONES_ADMIN: Seccion[] = [
  { ruta: "auditoria", etiqueta: "AUDITORÍA", icono: IcoAuditoria },
  { ruta: "administracion", etiqueta: "ADMINISTRACIÓN", icono: IcoAdministracion },
];

const claseNv = ({ isActive }: { isActive: boolean }) => (isActive ? "nv on" : "nv");

function iniciales(nombre: string) {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/** Marco del Módulo 01: barra superior, menú lateral propio del módulo y área de contenido. */
export default function ModuloLayout() {
  const { data: yo } = useYo();
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const salir = useMutation({
    mutationFn: cerrarSesion,
    onSettled: () => {
      queryClient.setQueryData(CLAVE_YO, null);
      navigate("/login", { replace: true });
    },
  });

  useEffect(() => {
    if (!menu) return;
    const cerrar = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("mousedown", cerrar);
    document.addEventListener("keydown", cerrar);
    return () => {
      document.removeEventListener("mousedown", cerrar);
      document.removeEventListener("keydown", cerrar);
    };
  }, [menu]);

  if (!yo) return null;
  const esAdmin = (yo.permisos.administracion ?? []).includes("ver");

  return (
    <div className="m01">
      <header className="top">
        <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
          <div className="logo" role="img" aria-label="Espacio reservado para el logotipo oficial del Tren Maya">
            LOGO
          </div>
          <span style={{ width: 1, height: 30, background: "#E3E5E8" }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
            <span style={{ fontSize: 14, lineHeight: "18px", fontWeight: 700, letterSpacing: ".06em", color: "#1E5B4F", whiteSpace: "nowrap" }}>
              SISTEMA DE CONTROL DE CGOFP
            </span>
            <span style={{ fontSize: 12, lineHeight: "16px", color: "#3F3F41", whiteSpace: "nowrap" }}>
              Coordinación General de Operación Ferroviaria de Pasajeros
            </span>
          </div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 4 }}>
          <div style={{ position: "relative" }} ref={menuRef}>
            <button type="button" className="prof" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
              <span
                aria-hidden="true"
                style={{ width: 36, height: 36, borderRadius: "50%", background: "#1E5B4F", color: "#FFFFFF", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 0 2px #FFFFFF, 0 0 0 3px #A68022" }}
              >
                {iniciales(yo.nombre)}
              </span>
              <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", lineHeight: 1.25 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: "#171717" }}>{yo.nombre}</span>
                <span style={{ fontSize: 12, color: "#6B6B6E" }}>{yo.rol_nombre}</span>
              </span>
              <span style={{ color: "#6B6B6E", display: "inline-flex" }}>
                <IcoAbajo tam={16} trazo={2} />
              </span>
            </button>
            {menu && (
              <div className="menu" role="menu" aria-label="Menú de perfil">
                <button type="button" className="mi dg" role="menuitem" onClick={() => salir.mutate()} disabled={salir.isPending}>
                  Cerrar sesión
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <aside className="side" aria-label="Navegación del módulo Colaboradores">
        <Link to="/" className="back">
          <IcoAtras tam={16} trazo={2} />
          Panel principal
        </Link>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "18px 20px 16px" }}>
          <span style={{ width: 40, height: 40, borderRadius: 10, background: "rgba(255,255,255,.1)", border: "1px solid rgba(166,128,34,.55)", color: "#D8CCAE", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <IcoUsuarios tam={20} />
          </span>
          <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.25 }}>
            <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: ".12em", color: "#D8CCAE" }}>MÓDULO 01</span>
            <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: ".04em" }}>COLABORADORES</span>
          </div>
        </div>
        <nav style={{ flex: 1, minHeight: 0, overflow: "auto", padding: "4px 12px", display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span className="grp">NAVEGACIÓN</span>
            {SECCIONES.map(({ ruta, etiqueta, icono: Icono }) => (
              <NavLink key={ruta} to={ruta} className={claseNv}>
                <Icono />
                {etiqueta}
              </NavLink>
            ))}
          </div>
          {esAdmin && (
            <div style={{ display: "flex", flexDirection: "column", gap: 2, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,.1)" }}>
              <span className="grp">
                <IcoCandado tam={12} trazo={2} />
                ADMINISTRADOR
              </span>
              {SECCIONES_ADMIN.map(({ ruta, etiqueta, icono: Icono }) => (
                <NavLink key={ruta} to={ruta} className={claseNv}>
                  <Icono />
                  {etiqueta}
                  <span className="adm">ADMIN</span>
                </NavLink>
              ))}
            </div>
          )}
        </nav>
      </aside>

      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
