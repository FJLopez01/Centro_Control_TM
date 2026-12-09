import { useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { ArrowRight, Lock } from 'lucide-react';
import { Logo } from '../componentes/Logo';
import { useTituloDocumento } from '../componentes/TituloDocumento';
import { useServicios } from '../servicios/ServiciosContexto';
import { useSesion } from '../sesion/SesionContexto';
import { useMenosMovimiento, useTemporizadores } from '../utilidades/movimiento';

const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** Duración mínima del estado «verificando» para que el botón complete su transformación. */
const ESPERA_MINIMA = 700;

interface Errores {
  usuario: string;
  contrasena: string;
  acceso: string;
}
const SIN_ERRORES: Errores = { usuario: '', contrasena: '', acceso: '' };

export function validarCredenciales(usuario: string, contrasena: string): Errores {
  const u = usuario.trim();
  return {
    usuario: !u
      ? 'Escribe tu usuario o correo institucional.'
      : u.includes('@') && !CORREO.test(u)
        ? 'Ese correo no tiene un formato válido.'
        : '',
    contrasena: contrasena ? '' : 'Escribe tu contraseña.',
    acceso: '',
  };
}

export function PantallaAcceso() {
  useTituloDocumento('Acceso');
  const { acceso } = useServicios();
  const sesion = useSesion();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const reducido = useMenosMovimiento();
  const despues = useTemporizadores();

  const [usuario, setUsuario] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [recordar, setRecordar] = useState(true);
  const [ayuda, setAyuda] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [sacudir, setSacudir] = useState(false);
  const [errores, setErrores] = useState<Errores>(SIN_ERRORES);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  const cuadro = useRef<number | null>(null);

  if (sesion.usuario && !saliendo) return <Navigate to="/" replace />;

  const destino = (ubicacion.state as { destino?: string } | null)?.destino ?? '/';

  function agitar() {
    setSacudir(true);
    despues(480, () => setSacudir(false));
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (cargando) return;
    const validacion = validarCredenciales(usuario, contrasena);
    if (validacion.usuario || validacion.contrasena) {
      setErrores(validacion);
      agitar();
      return;
    }
    setErrores(SIN_ERRORES);
    setAyuda(false);
    setCargando(true);
    const inicio = performance.now();
    const resultado = await acceso
      .iniciarSesion({ usuario, contrasena, recordar })
      .catch(() => ({ ok: false, motivo: 'conexion' }) as const);
    const restante = Math.max(0, ESPERA_MINIMA - (performance.now() - inicio));

    despues(reducido ? 0 : restante, () => {
      setCargando(false);
      if (resultado.ok) {
        setSaliendo(true);
        despues(reducido ? 0 : 620, () => {
          sesion.establecer(resultado.usuario);
          navegar(destino, { replace: true });
        });
        return;
      }
      const mensaje =
        resultado.motivo === 'credenciales'
          ? `Usuario o contraseña incorrectos. Te ${resultado.intentosRestantes === 1 ? 'queda 1 intento' : `quedan ${resultado.intentosRestantes} intentos`} antes del bloqueo temporal.`
          : resultado.motivo === 'bloqueado'
            ? `Acceso bloqueado temporalmente. Intenta de nuevo en ${resultado.minutos} min o escribe a la Mesa de Ayuda.`
            : 'No fue posible conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
      setErrores({ ...SIN_ERRORES, acceso: mensaje });
      agitar();
    });
  }

  function mover(e: MouseEvent<HTMLElement>) {
    if (reducido) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1;
    const y = ((e.clientY - r.top) / r.height) * 2 - 1;
    if (cuadro.current !== null) return;
    cuadro.current = requestAnimationFrame(() => {
      cuadro.current = null;
      setCursor({ x, y });
    });
  }

  const { x: mx, y: my } = cursor;
  const t = (v: number) => v.toFixed(1);
  const planos = saliendo
    ? ['translate(-160%, -90%) rotate(-24deg)', 'translate(60%, -120%) rotate(22deg)', 'translate(80%, 40%) rotate(40deg)']
    : [
        `translate(calc(-50% - 250px + ${t(mx * 34)}px), calc(-50% - 40px + ${t(my * 24)}px)) rotate(-12deg)`,
        `translate(calc(-50% + 240px + ${t(mx * 22)}px), calc(-50% - 70px + ${t(my * 16)}px)) rotate(9deg)`,
        `translate(calc(-50% + 170px + ${t(mx * 46)}px), calc(-50% + 170px + ${t(my * 32)}px)) rotate(20deg)`,
      ];
  const errUsuario = Boolean(errores.usuario || errores.acceso);
  const errContrasena = Boolean(errores.contrasena || errores.acceso);

  return (
    <main
      className={`ac-stage${saliendo ? ' out' : ''}`}
      onMouseMove={mover}
      onMouseLeave={() => setCursor({ x: 0, y: 0 })}
    >
      <div
        className="ac-word"
        aria-hidden="true"
        style={{ transform: `translate(calc(-50% + ${t(mx * -28)}px), calc(-50% + ${t(my * -18)}px))` }}
      >
        CONTROL
      </div>
      <div className="ac-plane" aria-hidden="true" style={{ width: 340, height: 420, background: 'var(--color-col)', transform: planos[0] }} />
      <div className="ac-plane" aria-hidden="true" style={{ width: 300, height: 380, background: 'var(--color-vac)', transform: planos[1] }} />
      <div className="ac-plane" aria-hidden="true" style={{ width: 260, height: 330, background: 'var(--color-inc)', transform: planos[2] }} />

      {/* La entrada vive en un contenedor propio: así la sacudida no reinicia la animación de aparición. */}
      <div className="ac-entrada up d2">
      <form
        className={`ac-card${sacudir ? ' shake' : ''}`}
        style={{
          transform: saliendo
            ? 'scale(1.06) translateY(-10px)'
            : `rotateX(${(my * -4).toFixed(2)}deg) rotateY(${(mx * 5).toFixed(2)}deg)`,
        }}
        onSubmit={enviar}
        noValidate
      >
        <div className="ac-top">
          <div className="flex items-center gap-3">
            <Logo ancho={44} />
            <span className="text-[13px] font-extrabold tracking-[.14em]">CGOFP</span>
          </div>
          <span className="ac-segura">
            <Lock size={14} strokeWidth={2} aria-hidden="true" />
            Conexión segura
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <h1 className="ac-h1">
            Centro de
            <br />
            Control
          </h1>
          <p className="ac-lead">Entra para gestionar colaboradores, vacaciones e incidencias.</p>
        </div>

        {errores.acceso && (
          <div className="ac-alert" role="alert">
            <i aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round">
                <path d="M12 7v6" />
                <path d="M12 17h.01" />
              </svg>
            </i>
            <span>{errores.acceso}</span>
          </div>
        )}

        <div className="ac-campos">
          <div className="ac-campo">
            <div className={`ac-f${errUsuario ? ' err' : ''}`}>
              <label htmlFor="ac-usuario">Usuario o correo institucional</label>
              <input
                className="ac-in"
                id="ac-usuario"
                type="text"
                autoComplete="username"
                placeholder="nombre@cgofp.gob.mx"
                value={usuario}
                onChange={(e) => {
                  setUsuario(e.target.value);
                  setErrores((p) => ({ ...p, usuario: '', acceso: '' }));
                }}
                aria-invalid={errUsuario}
                aria-describedby={errores.usuario ? 'ac-usuario-err' : undefined}
              />
            </div>
            {errores.usuario && (
              <span className="ac-msg" id="ac-usuario-err">
                {errores.usuario}
              </span>
            )}
          </div>
          <div className="ac-campo">
            <div className={`ac-f${errContrasena ? ' err' : ''}`}>
              <label htmlFor="ac-contrasena">Contraseña</label>
              <input
                className="ac-in"
                id="ac-contrasena"
                type={mostrar ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="••••••••"
                value={contrasena}
                onChange={(e) => {
                  setContrasena(e.target.value);
                  setErrores((p) => ({ ...p, contrasena: '', acceso: '' }));
                }}
                aria-invalid={errContrasena}
                aria-describedby={errores.contrasena ? 'ac-contrasena-err' : undefined}
              />
              <button
                className="ac-eye"
                type="button"
                onClick={() => setMostrar((v) => !v)}
                aria-pressed={mostrar}
                aria-label={mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {mostrar ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
            {errores.contrasena && (
              <span className="ac-msg" id="ac-contrasena-err">
                {errores.contrasena}
              </span>
            )}
          </div>
        </div>

        <div className="ac-fila">
          <label className="ac-chk">
            <input type="checkbox" checked={recordar} onChange={() => setRecordar((v) => !v)} />
            <span aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12l5 5 9-10" />
              </svg>
            </span>
            Recordar sesión
          </label>
          <button className="ac-link" type="button" onClick={() => setAyuda((v) => !v)} aria-expanded={ayuda}>
            ¿Olvidaste tu acceso?
          </button>
        </div>
        {ayuda && (
          <div className="ac-help">
            Escribe a la Mesa de Ayuda de Sistemas para restablecer tu contraseña. La solicitud queda registrada.
          </div>
        )}

        <div className="ac-btnwrap">
          <button
            className={`ac-btn${cargando ? ' busy' : ''}`}
            type="submit"
            disabled={cargando || saliendo}
            aria-busy={cargando}
            aria-label={cargando ? 'Verificando credenciales' : 'Entrar al sistema'}
          >
            {cargando ? (
              <span className="ac-spin" aria-hidden="true" />
            ) : (
              <>
                <span>Entrar</span>
                <span className="knob" aria-hidden="true">
                  <ArrowRight size={18} strokeWidth={2.2} />
                </span>
              </>
            )}
          </button>
        </div>
        {cargando && (
          <span className="ac-status" role="status">
            Verificando tus credenciales…
          </span>
        )}
      </form>
      </div>
    </main>
  );
}
