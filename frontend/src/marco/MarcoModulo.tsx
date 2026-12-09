import { useEffect, useState, type CSSProperties } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import type { Modulo } from '../config/modulos';
import { Logo } from '../componentes/Logo';
import { useUsuario } from '../sesion/SesionContexto';
import { corte } from '../utilidades/formato';
import { useMenosMovimiento } from '../utilidades/movimiento';
import { CambioModulo } from './CambioModulo';

/** Marco común: barra de vidrio, encabezado con subnavegación y la sección activa. */
export function MarcoModulo({ modulo }: { modulo: Modulo }) {
  const usuario = useUsuario();
  const ubicacion = useLocation();
  const reducido = useMenosMovimiento();
  const conApertura = Boolean((ubicacion.state as { apertura?: boolean } | null)?.apertura);
  const [cortina, setCortina] = useState(conApertura && !reducido);

  // La cortina continúa la apertura circular del menú y se retira sola.
  useEffect(() => {
    if (!conApertura || reducido) return;
    setCortina(true);
    const id = window.setTimeout(() => setCortina(false), 1200);
    return () => window.clearTimeout(id);
  }, [modulo.id, conApertura, reducido]);

  const seccion = modulo.secciones.find((s) => ubicacion.pathname.startsWith(`/${modulo.id}/${s.ruta}`));
  const estilo = { '--mod': modulo.color, '--mod-suave': modulo.colorSuave } as CSSProperties;

  return (
    <div style={estilo}>
      {cortina && (
        <div className="c-intro" aria-hidden="true">
          <span>{modulo.nombre}</span>
        </div>
      )}
      <div className="c-page">
        <div className="c-word" aria-hidden="true">
          {modulo.palabraFondo}
        </div>

        <header className="c-nav up d1">
          <div className="c-nav-izq">
            <Logo />
            <span className="c-marca c-hide-sm">Centro de Control</span>
            <nav className="c-crumb" aria-label="Ubicación">
              <span className="c-hide-sm" aria-hidden="true">/</span>
              <b>
                <i aria-hidden="true" />
                {modulo.nombre}
              </b>
              {seccion && (
                <>
                  <span aria-hidden="true">/</span>
                  <span aria-current="page">{seccion.etiqueta}</span>
                </>
              )}
            </nav>
          </div>
          <div className="c-nav-der">
            <div className="c-yo c-hide-sm">
              <span className="c-yo-ini" aria-hidden="true">
                {usuario.iniciales}
              </span>
              <span className="c-yo-tx">
                <b>{usuario.nombre}</b>
                <small>{usuario.area}</small>
              </span>
            </div>
            <CambioModulo actual={modulo} />
            <Link className="c-home" to="/" aria-label="Menú de bienvenida">
              <ArrowLeft size={16} strokeWidth={2.2} aria-hidden="true" />
              <span className="c-hide-sm">Menú de bienvenida</span>
            </Link>
          </div>
        </header>

        <div className="c-head">
          <div className="c-head-tx">
            <span className="c-eyebrow up d2">
              Módulo {modulo.numero} · {modulo.nombre}
            </span>
            <h1 className="c-titulo up d3">{seccion?.etiqueta ?? modulo.nombre}</h1>
            <span className="c-corte num up d4">
              {corte(new Date())} · {modulo.contexto}
            </span>
          </div>
          <nav className="c-sub up d4" aria-label={`Secciones de ${modulo.nombre}`}>
            {modulo.secciones.map((s) => (
              <NavLink key={s.ruta} to={`/${modulo.id}/${s.ruta}`}>
                {s.etiqueta}
              </NavLink>
            ))}
          </nav>
        </div>

        <main className="c-main" key={seccion?.ruta}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
