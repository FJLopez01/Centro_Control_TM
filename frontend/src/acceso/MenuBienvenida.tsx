import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowRight, LogOut } from 'lucide-react';
import { MODULOS, rutaModulo, type Modulo } from '../config/modulos';
import { IconoModulo } from '../componentes/IconoModulo';
import { Logo } from '../componentes/Logo';
import { useTituloDocumento } from '../componentes/TituloDocumento';
import type { ResumenGeneral } from '../servicios/contratos';
import { useServicios } from '../servicios/ServiciosContexto';
import { useSesion, useUsuario } from '../sesion/SesionContexto';
import { fechaLarga, formatoEntero, saludo } from '../utilidades/formato';
import { useMenosMovimiento, useTemporizadores } from '../utilidades/movimiento';

const RETARDOS = ['.25s', '.35s', '.45s'];
/** Tiempo de la apertura circular antes de cambiar de pantalla. */
const APERTURA_MS = 1150;

export function MenuBienvenida() {
  useTituloDocumento('Menú de bienvenida');
  const usuario = useUsuario();
  const { salir } = useSesion();
  const { resumen: servicioResumen } = useServicios();
  const navegar = useNavigate();
  const reducido = useMenosMovimiento();
  const despues = useTemporizadores();

  const [activo, setActivo] = useState(0);
  const [elegido, setElegido] = useState<Modulo | null>(null);
  const [resumen, setResumen] = useState<ResumenGeneral | null>(null);
  const [errorResumen, setErrorResumen] = useState(false);

  useEffect(() => {
    let vigente = true;
    servicioResumen
      .obtenerResumen()
      .then((r) => vigente && setResumen(r))
      .catch(() => vigente && setErrorResumen(true));
    return () => {
      vigente = false;
    };
  }, [servicioResumen]);

  function abrir(modulo: Modulo) {
    if (elegido) return;
    if (reducido) {
      navegar(rutaModulo(modulo));
      return;
    }
    setElegido(modulo);
    despues(APERTURA_MS, () => navegar(rutaModulo(modulo), { state: { apertura: true } }));
  }

  const ahora = new Date();

  return (
    <div className="hub">
      <header className="c-nav up d1">
        <div className="c-nav-izq">
          <Logo />
          <span className="c-marca">Centro de Control</span>
          <span className="c-sigla c-hide-sm">CGOFP</span>
        </div>
        <div className="c-nav-der">
          <span className="c-hide-sm text-sm font-medium text-tinta-3">{fechaLarga(ahora)}</span>
          <div className="c-yo">
            <span className="c-yo-ini" aria-hidden="true">
              {usuario.iniciales}
            </span>
            <span className="c-yo-tx">
              <b>{usuario.nombre}</b>
              <small>{usuario.area}</small>
            </span>
          </div>
          <button className="c-home salir" type="button" onClick={() => void salir()}>
            <LogOut size={16} strokeWidth={2} aria-hidden="true" />
            Salir
          </button>
        </div>
      </header>

      <div className="hub-grid">
        <section className="hub-izq">
          <div className="hub-saludo">
            <span className="hub-ey up d2">
              {saludo(ahora)} · {usuario.area}
            </span>
            <h1 className="hub-nombre up d3">{usuario.nombreCorto},</h1>
            <p className="hub-preg up d4">¿por dónde empezamos hoy?</p>
          </div>

          <div className="hub-pulso up d5" aria-busy={!resumen && !errorResumen}>
            <h2>Pulso del día</h2>
            {errorResumen ? (
              <p className="m-0 border-t border-linea pt-3.5 text-sm text-tinta-3">
                No fue posible cargar los indicadores. Vuelve a abrir el menú en unos minutos.
              </p>
            ) : resumen ? (
              <dl>
                {resumen.pulso.map((p) => (
                  <div key={p.etiqueta}>
                    <dt className="num">{formatoEntero(p.valor)}</dt>
                    <dd>
                      <b>{p.etiqueta}</b>
                      <small className="num">{p.nota}</small>
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <div aria-label="Cargando indicadores">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="sk" />
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="hub-acc" aria-label="Módulos del sistema">
          {MODULOS.map((m, i) => {
            const metrica = resumen?.modulos[m.id];
            const valor = metrica ? formatoEntero(metrica.valor) : '—';
            return (
              <button
                key={m.id}
                className={`hub-panel${activo === i ? ' on' : ''}`}
                type="button"
                style={{ background: m.color, animationDelay: RETARDOS[i] }}
                onClick={() => abrir(m)}
                onMouseEnter={() => setActivo(i)}
                onFocus={() => setActivo(i)}
                aria-label={`${m.nombre}: ${m.descripcion}${metrica ? ` ${valor} ${metrica.etiqueta}.` : ''}`}
              >
                <span className="deco" aria-hidden="true" />
                <span className="deco2" aria-hidden="true" />
                <span className="hub-mini" aria-hidden="true">
                  <span className="disp text-[15px] font-bold opacity-85">{m.numero}</span>
                  <span className="hub-vert">{m.nombre}</span>
                  <span className="disp num text-[26px] font-extrabold">{valor}</span>
                </span>
                <span className="hub-full" aria-hidden="true">
                  <span className="flex items-center justify-between">
                    <span className="hub-ic">
                      <IconoModulo id={m.id} size={30} strokeWidth={1.6} color="#fff" />
                    </span>
                    <span className="disp text-[15px] font-bold opacity-85">{m.numero}</span>
                  </span>
                  <span className="hub-tit">{m.nombre}</span>
                  <span className="hub-desc">{m.descripcion}</span>
                  <span className="hub-tags">
                    {m.etiquetas.map((t) => (
                      <span key={t} className="hub-tag">
                        {t}
                      </span>
                    ))}
                  </span>
                  <span className="hub-pie">
                    <span className="hub-met">
                      <b className="num">{valor}</b>
                      {metrica && (
                        <>
                          <span>{metrica.etiqueta}</span>
                          <small className="num">{metrica.nota}</small>
                        </>
                      )}
                    </span>
                    <span className="hub-go">
                      Entrar
                      <span className="knob" style={{ color: m.color }}>
                        <ArrowRight size={20} strokeWidth={2.2} />
                      </span>
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </section>
      </div>

      {elegido && (
        <div className="hub-enter" style={{ background: elegido.color }} role="status" aria-live="polite">
          <div className="hub-enter-in">
            <span className="hub-enter-ey up d3">Entrando al módulo {elegido.numero}…</span>
            <span className="hub-enter-t up d4">{elegido.nombre}</span>
            <div className="hub-enter-track">
              <div className="hub-enter-bar" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
