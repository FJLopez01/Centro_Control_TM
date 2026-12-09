import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Capa } from '../../componentes/Capa';
import { useDialogo } from '../../componentes/useDialogo';
import { useServicios } from '../../servicios/ServiciosContexto';
import { fechaCorta } from '../../utilidades/formato';
import { COORDINACION_PROPIA, PUESTOS, coordinacion, coordinacionesPorUnidad } from './catalogos';
import {
  ETIQUETA_VIGENCIA,
  cambiosComision,
  capturaInicial,
  comisionEnCurso,
  modosDisponibles,
  validarComision,
  vigencia,
  type CapturaComision,
  type ModoComision,
} from './comisiones';
import { Campo, Segmento, Selector, aria } from './alta/campos';
import { claseEstatus, etiquetaEstatus, iniciales, nombreCompleto, nombrePuesto, normalizar } from './reglas';
import type { Colaborador } from './tipos';

interface Props {
  readonly colaboradores: readonly Colaborador[];
  /** Persona preseleccionada; sin ella el flujo empieza eligiendo a quién enviar. */
  readonly colaboradorId: string | null;
  readonly modo: ModoComision | null;
  readonly hoy: string;
  readonly alCerrar: () => void;
  readonly alAplicar: (c: Colaborador, modo: ModoComision) => void;
}

const PASOS = ['Colaborador', 'Datos del movimiento', 'Confirmar'] as const;

const INTRO: Readonly<Record<ModoComision, string>> = {
  enviar: 'Personal propio de CGOFP que saldrá a apoyar a otra coordinación. Conserva su plaza durante la comisión.',
  vigencia: 'Comisionado recibido sin vigencia registrada. Captura las fechas y el oficio de la comisión.',
  prorrogar: 'Amplía la fecha de término con el oficio que la respalda.',
  concluir: 'Registra la fecha en que termina la comisión.',
};

/** Puede elegirse para enviar en comisión: personal propio activo sin una comisión en curso. */
function enviable(c: Colaborador): boolean {
  return modosDisponibles(c).includes('enviar');
}

/** Flujo guiado de comisión en 3 pasos: colaborador, datos y confirmación con antes → después. */
export function ModalComision({ colaboradores, colaboradorId, modo, hoy, alCerrar, alAplicar }: Props) {
  const { colaboradores: servicio } = useServicios();
  const inicial = colaboradorId ? colaboradores.find((c) => c.id === colaboradorId) : undefined;
  const [persona, setPersona] = useState<Colaborador | undefined>(inicial);
  const [f, setF] = useState<CapturaComision | null>(inicial ? capturaInicial(inicial, hoy, modo ?? undefined) : null);
  const [paso, setPaso] = useState(inicial ? 1 : 0);
  const [busqueda, setBusqueda] = useState('');
  const [intentado, setIntentado] = useState(false);
  const [sacudidas, setSacudidas] = useState(0);
  const [aplicando, setAplicando] = useState(false);
  const [errorServidor, setErrorServidor] = useState('');
  const dialogo = useRef<HTMLDivElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);

  const cerrar = () => {
    if (!aplicando) alCerrar();
  };
  useDialogo(dialogo, cerrar);

  useEffect(() => {
    cuerpo.current?.querySelector<HTMLElement>('input, select, button')?.focus({ preventScroll: true });
  }, [paso]);
  useEffect(() => {
    if (sacudidas) cuerpo.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [sacudidas]);

  const candidatos = useMemo(() => {
    const q = normalizar(busqueda.trim());
    return colaboradores
      .filter(enviable)
      .filter((c) => !q || q.split(/\s+/).every((w) => normalizar([nombreCompleto(c), c.numero, c.curp].join(' ')).includes(w)))
      .slice(0, 40);
  }, [colaboradores, busqueda]);

  const errores = persona && f ? validarComision(persona, f) : {};
  const visibles = intentado ? errores : {};
  const actual = persona ? comisionEnCurso(persona) : null;
  const modos = persona ? modosDisponibles(persona) : [];

  function elegir(c: Colaborador) {
    setPersona(c);
    setF(capturaInicial(c, hoy, 'enviar'));
    setIntentado(false);
    setPaso(1);
  }

  function cambiar<K extends keyof CapturaComision>(campo: K, valor: CapturaComision[K]) {
    setF((x) => (x ? { ...x, [campo]: valor } : x));
    setErrorServidor('');
  }

  async function continuar() {
    if (!persona || !f) return;
    if (paso === 1) {
      if (Object.keys(errores).length) {
        setIntentado(true);
        setSacudidas((n) => n + 1);
        return;
      }
      setPaso(2);
      return;
    }
    setAplicando(true);
    const r = await servicio.gestionarComision(persona.id, f).catch(() => ({ ok: false as const, mensaje: 'No se pudo aplicar. Revisa tu conexión e inténtalo de nuevo.' }));
    setAplicando(false);
    if (r.ok) alAplicar(r.colaborador, f.modo);
    else setErrorServidor(r.mensaje);
  }

  function atras() {
    if (paso === 2) setPaso(1);
    else if (paso === 1 && !inicial) {
      setPaso(0);
      setPersona(undefined);
      setF(null);
      setIntentado(false);
    }
  }

  const ficha = persona && (
    <div className="mv-pp">
      <span className="og-av lg">{iniciales(persona)}</span>
      <span className="mv-pp-t">
        <b>{nombreCompleto(persona)}</b>
        <small>
          <span className="num">N.º {persona.numero}</span> · {nombrePuesto(persona) || '—'}
        </small>
      </span>
      <span className={`st ${claseEstatus(persona)}`}>{etiquetaEstatus(persona)}</span>
    </div>
  );

  const destinos = coordinacionesPorUnidad()
    .map((g) => ({ ...g, coordinaciones: g.coordinaciones.filter((c) => c.clave !== COORDINACION_PROPIA) }))
    .filter((g) => g.coordinaciones.length);
  const vActual = vigencia(actual, hoy);
  const cambios = persona && f ? cambiosComision(persona, f) : [];
  const puedeAtras = !aplicando && (paso === 2 || (paso === 1 && !inicial));

  return (
    <Capa>
      <div className="ov dark" aria-hidden="true" />
      <div className="md-wrap">
        <div
          ref={dialogo}
          className={`mv-sh com${sacudidas ? (sacudidas % 2 ? ' shk1' : ' shk2') : ''}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="mv-title"
        >
          <header className="mv-h">
            <div className="mv-h-t">
              <span className="mv-k">Gestionar</span>
              <h2 id="mv-title" className="disp">
                Comisión
              </h2>
            </div>
            <ol className="mv-steps" aria-label="Pasos">
              {PASOS.map((l, i) => (
                <li key={l} className={`${paso === i ? 'on' : ''}${paso > i ? ' done' : ''}`} aria-current={paso === i ? 'step' : undefined}>
                  <span className="num">{i + 1}</span>
                  {l}
                </li>
              ))}
            </ol>
            <button className="x-btn" type="button" aria-label="Cerrar movimiento" onClick={cerrar}>
              <X size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </header>

          <div className="mv-b" ref={cuerpo} key={paso}>
            {paso === 0 && (
              <div className="mv-pick">
                <p className="og-p-txt">¿A quién se envía en comisión? Solo aparece personal propio activo sin una comisión en curso.</p>
                <label className="dx-q">
                  <Search size={18} strokeWidth={2.2} color="#5E5A63" aria-hidden="true" />
                  <input type="search" placeholder="Nombre, N.º de empleado o CURP…" aria-label="Buscar colaborador" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
                </label>
                <div className="mv-pick-l" role="listbox" aria-label="Colaboradores">
                  {candidatos.map((c, i) => (
                    <button key={c.id} className="mv-pk lt" type="button" role="option" aria-selected={false} onClick={() => elegir(c)} style={{ animationDelay: `${Math.min(i, 12) * 0.025}s` }}>
                      <span className="og-av">{iniciales(c)}</span>
                      <span className="mv-pk-t">
                        <b>{nombreCompleto(c)}</b>
                        <small>
                          <span className="num">N.º {c.numero}</span> · {PUESTOS[c.puesto]?.nombre ?? c.puestoOrigen} · {c.sede}
                        </small>
                      </span>
                      <span className={`st ${claseEstatus(c)}`}>{etiquetaEstatus(c)}</span>
                    </button>
                  ))}
                  {!candidatos.length && <p className="og-nil p-4">Nadie coincide con la búsqueda.</p>}
                </div>
              </div>
            )}

            {paso === 1 && persona && f && (
              <>
                {ficha}
                <p className="og-p-txt">{INTRO[f.modo]}</p>
                {actual && (
                  <div className="mv-cur">
                    <span className="og-p-ey text-[#B9BBF7]!">Comisión actual</span>
                    <b>
                      {actual.sentido === 'enviada'
                        ? `Enviado a ${coordinacion(actual.coordinacion)?.nombre ?? actual.coordinacion}`
                        : `Comisionado de ${coordinacion(persona.coordinacion)?.nombre ?? persona.coordinacion}`}
                    </b>
                    <span className="num">
                      {fechaCorta(actual.inicio)} → {fechaCorta(actual.fin)} · {actual.oficio || 'sin oficio'}
                    </span>
                    <span className={`vg ${vActual.estado} self-start`}>{ETIQUETA_VIGENCIA[vActual.estado]}</span>
                  </div>
                )}
                {modos.length > 1 && (
                  <Segmento
                    etiqueta="Acción sobre la comisión"
                    opciones={[
                      { valor: 'prorrogar', etiqueta: 'Prorrogar vigencia' },
                      { valor: 'concluir', etiqueta: 'Concluir comisión' },
                    ]}
                    valor={f.modo}
                    alElegir={(m) => {
                      cambiar('modo', m);
                      setIntentado(false);
                    }}
                  />
                )}
                <div className="fg">
                  {f.modo === 'enviar' && (
                    <Campo id="mv-dest" etiqueta="Coordinación destino" obligatorio error={visibles.destino} ancho>
                      <Selector {...aria('mv-dest', visibles.destino)} value={f.destino} onChange={(e) => cambiar('destino', e.target.value)}>
                        <option value="">Selecciona la coordinación destino</option>
                        {destinos.map((g) => (
                          <optgroup key={g.unidad} label={g.unidad}>
                            {g.coordinaciones.map((c) => (
                              <option key={c.clave} value={c.clave}>
                                {c.clave} · {c.nombre.replace('Coordinación General', 'C. G.')}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </Selector>
                    </Campo>
                  )}
                  {(f.modo === 'enviar' || f.modo === 'vigencia') && (
                    <>
                      <Campo id="mv-ini" etiqueta="Inicio" obligatorio error={visibles.inicio}>
                        <input {...aria('mv-ini', visibles.inicio)} className="in" type="date" value={f.inicio} onChange={(e) => cambiar('inicio', e.target.value)} />
                      </Campo>
                      <Campo id="mv-fin" etiqueta="Término" obligatorio error={visibles.fin}>
                        <input {...aria('mv-fin', visibles.fin)} className="in" type="date" value={f.fin} onChange={(e) => cambiar('fin', e.target.value)} />
                      </Campo>
                      <Campo id="mv-ofi" etiqueta="Oficio de comisión" obligatorio error={visibles.oficio} ancho={f.modo === 'vigencia'}>
                        <input {...aria('mv-ofi', visibles.oficio)} className="in mono" placeholder="Ej. OF-CGOFP/2026/131" maxLength={60} value={f.oficio} onChange={(e) => cambiar('oficio', e.target.value)} />
                      </Campo>
                    </>
                  )}
                  {f.modo === 'enviar' && (
                    <Campo id="mv-mot" etiqueta="Motivo">
                      <input id="mv-mot" className="in" placeholder="Opcional" maxLength={240} value={f.motivo} onChange={(e) => cambiar('motivo', e.target.value)} />
                    </Campo>
                  )}
                  {f.modo === 'prorrogar' && (
                    <>
                      <Campo id="mv-nfin" etiqueta="Nueva fecha de término" obligatorio error={visibles.nuevoFin}>
                        <input {...aria('mv-nfin', visibles.nuevoFin)} className="in" type="date" value={f.nuevoFin} onChange={(e) => cambiar('nuevoFin', e.target.value)} />
                      </Campo>
                      <Campo id="mv-ofi" etiqueta="Oficio de prórroga" obligatorio error={visibles.oficio}>
                        <input {...aria('mv-ofi', visibles.oficio)} className="in mono" placeholder="Ej. OF-CGOFP/2026/140" maxLength={60} value={f.oficio} onChange={(e) => cambiar('oficio', e.target.value)} />
                      </Campo>
                    </>
                  )}
                  {f.modo === 'concluir' && (
                    <>
                      <Campo id="mv-fc" etiqueta="Fecha de conclusión" obligatorio error={visibles.fecha}>
                        <input {...aria('mv-fc', visibles.fecha)} className="in" type="date" value={f.fecha} onChange={(e) => cambiar('fecha', e.target.value)} />
                      </Campo>
                      <Campo etiqueta="Qué pasará">
                        <p className="og-p-txt">
                          {persona.coordinacion === COORDINACION_PROPIA
                            ? 'Regresa a su plaza en CGOFP con estatus Activo.'
                            : `Regresa a ${coordinacion(persona.coordinacion)?.nombre ?? persona.coordinacion} y deja de contar como comisionado recibido. Su expediente se conserva.`}
                        </p>
                      </Campo>
                    </>
                  )}
                </div>
              </>
            )}

            {paso === 2 && persona && f && (
              <>
                {ficha}
                <h3 className="disp mv-ct">Revisa el movimiento antes de aplicarlo</h3>
                <ul className="mv-diff">
                  {cambios.map((d, i) => (
                    <li key={d.etiqueta} style={{ animationDelay: `${i * 0.05}s` }}>
                      <span className="lb">{d.etiqueta}</span>
                      <s>{d.antes}</s>
                      <b>{d.despues}</b>
                    </li>
                  ))}
                </ul>
                {f.modo === 'enviar' && f.motivo.trim() && (
                  <dl className="mv-ctx">
                    <div>
                      <dt>Motivo</dt>
                      <dd>{f.motivo.trim()}</dd>
                    </div>
                  </dl>
                )}
              </>
            )}

            {errorServidor && (
              <span className="fe" role="alert">
                {errorServidor}
              </span>
            )}
          </div>

          <footer className="md-foot mv-f">
            {puedeAtras && (
              <button className="pill-btn ghost lg" type="button" onClick={atras}>
                Atrás
              </button>
            )}
            <span className="flex-1" />
            <button className="pill-btn ghost lg" type="button" onClick={cerrar} disabled={aplicando}>
              Cancelar
            </button>
            {paso > 0 && (
              <button className="pill-btn lg mv-next" type="button" onClick={() => void continuar()} disabled={aplicando} aria-busy={aplicando}>
                {aplicando && <span className="og-spin" aria-hidden="true" />}
                {paso === 2 ? (aplicando ? 'Aplicando…' : 'Aplicar movimiento') : 'Continuar'}
              </button>
            )}
          </footer>
        </div>
      </div>
    </Capa>
  );
}
