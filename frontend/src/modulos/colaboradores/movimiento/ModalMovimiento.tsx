import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Capa } from '../../../componentes/Capa';
import { useDialogo } from '../../../componentes/useDialogo';
import { useServicios } from '../../../servicios/ServiciosContexto';
import { PUESTOS } from '../catalogos';
import { modosDisponibles, type CapturaComision, type ModoComision } from '../comisiones';
import {
  TITULO_MOVIMIENTO,
  cambiarPuesto,
  cambiosMovimiento,
  capturaInicial,
  puedeAplicar,
  validarMovimiento,
  type CapturaBaja,
  type CapturaInformacion,
  type CapturaMovimiento,
  type CapturaPuesto,
  type Movimiento,
  type TipoMovimiento,
} from '../reglasMovimientos';
import { claseEstatus, etiquetaEstatus, iniciales, nombreCompleto, nombrePuesto, normalizar } from '../reglas';
import type { Colaborador } from '../tipos';
import { FormBaja } from './FormBaja';
import { FormComision } from './FormComision';
import { FormInformacion } from './FormInformacion';
import { FormPuesto } from './FormPuesto';
import './flujo.css';

interface Props {
  readonly tipo: TipoMovimiento;
  readonly colaboradores: readonly Colaborador[];
  /** Persona preseleccionada; sin ella el flujo empieza eligiendo a quién aplicar el movimiento. */
  readonly colaboradorId: string | null;
  /** Solo para comisiones: acción inicial (enviar, vigencia, prorrogar, concluir). */
  readonly modoComision?: ModoComision | undefined;
  /** Restringe a quién puede elegirse en el primer paso (además de las reglas del movimiento). */
  readonly elegible?: ((c: Colaborador) => boolean) | undefined;
  readonly hoy: string;
  readonly alCerrar: () => void;
  readonly alAplicar: (c: Colaborador, movimiento: Movimiento, captura: CapturaMovimiento) => void;
}

const PASOS = ['Colaborador', 'Datos del movimiento', 'Confirmar'] as const;

const PREGUNTA: Readonly<Record<TipoMovimiento, string>> = {
  edit: '¿De quién actualizas la información? Aparece el personal activo y comisionado.',
  pue: '¿A quién cambias de puesto o adscripción?',
  com: '¿A quién se envía en comisión? Solo aparece personal propio activo sin una comisión en curso.',
  baja: '¿A quién das de baja? Solo aparece personal activo o comisionado.',
};

/** Flujo guiado en 3 pasos (colaborador, datos, confirmación con antes → después) para los cuatro movimientos. */
export function ModalMovimiento({ tipo, colaboradores, colaboradorId, modoComision, elegible, hoy, alCerrar, alAplicar }: Props) {
  const { colaboradores: servicio } = useServicios();
  const inicial = colaboradorId ? colaboradores.find((c) => c.id === colaboradorId) : undefined;
  const [persona, setPersona] = useState<Colaborador | undefined>(inicial);
  const [m, setM] = useState<CapturaMovimiento | null>(inicial ? capturaInicial(tipo, inicial, hoy, modoComision) : null);
  const [paso, setPaso] = useState(inicial ? 1 : 0);
  const [busqueda, setBusqueda] = useState('');
  const [intentado, setIntentado] = useState(false);
  const [sacudidas, setSacudidas] = useState(0);
  const [aplicando, setAplicando] = useState(false);
  const [errorServidor, setErrorServidor] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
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
      .filter((c) => puedeAplicar(tipo, c) && (!elegible || elegible(c)))
      .filter((c) => !q || q.split(/\s+/).every((w) => normalizar([nombreCompleto(c), c.numero, c.curp].join(' ')).includes(w)))
      .slice(0, 40);
  }, [colaboradores, busqueda, tipo, elegible]);

  const errores = persona && m ? validarMovimiento(persona, m, colaboradores) : {};
  const visibles = intentado ? errores : {};

  function elegir(c: Colaborador) {
    setPersona(c);
    setM(capturaInicial(tipo, c, hoy, modoComision ?? modosDisponibles(c)[0]));
    setIntentado(false);
    setPaso(1);
  }

  /** Cambia un campo de la captura del tipo en curso. */
  function cambiarCon<T>(aplicar: (d: T) => T) {
    setM((x) => (x ? ({ tipo: x.tipo, datos: aplicar(x.datos as T) } as CapturaMovimiento) : x));
    setErrorServidor('');
  }
  const campo =
    <T,>() =>
    <K extends keyof T>(k: K, v: T[K]) =>
      cambiarCon<T>((d) => ({ ...d, [k]: v }));

  async function continuar() {
    if (!persona || !m) return;
    if (paso === 1) {
      if (Object.keys(errores).length) {
        setIntentado(true);
        setSacudidas((n) => n + 1);
        return;
      }
      setConfirmacion('');
      setPaso(2);
      return;
    }
    if (m.tipo === 'baja' && confirmacion !== persona.numero) {
      setSacudidas((n) => n + 1);
      return;
    }
    setAplicando(true);
    const r = await servicio.aplicarMovimiento(persona.id, m).catch(() => ({ ok: false as const, mensaje: 'No se pudo aplicar. Revisa tu conexión e inténtalo de nuevo.' }));
    setAplicando(false);
    if (r.ok) alAplicar(r.colaborador, r.movimiento, m);
    else setErrorServidor(r.mensaje);
  }

  function atras() {
    if (paso === 2) setPaso(1);
    else if (paso === 1 && !inicial) {
      setPaso(0);
      setPersona(undefined);
      setM(null);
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

  const cambios = persona && m ? cambiosMovimiento(persona, m) : [];
  const puedeAtras = !aplicando && (paso === 2 || (paso === 1 && !inicial));
  const esBaja = m?.tipo === 'baja';
  const confirmada = Boolean(persona && confirmacion === persona.numero);
  const errorConfirmacion = Boolean(persona && confirmacion.length >= persona.numero.length && !confirmada);
  const { titulo, antetitulo } = TITULO_MOVIMIENTO[tipo];
  const contexto: { k: string; v: string }[] = [];
  if (m?.tipo === 'com' && m.datos.modo === 'enviar' && m.datos.motivo.trim()) contexto.push({ k: 'Motivo', v: m.datos.motivo.trim() });
  if (m?.tipo === 'baja' && m.datos.observaciones.trim()) contexto.push({ k: 'Observaciones', v: m.datos.observaciones.trim() });

  return (
    <Capa>
      <div className="ov dark" aria-hidden="true" />
      <div className="md-wrap">
        <div ref={dialogo} className={`mv-sh ${tipo}${sacudidas ? (sacudidas % 2 ? ' shk1' : ' shk2') : ''}`} role="dialog" aria-modal="true" aria-labelledby="mv-title">
          <header className="mv-h">
            <div className="mv-h-t">
              <span className="mv-k">{antetitulo}</span>
              <h2 id="mv-title" className="disp">
                {titulo}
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
                <p className="og-p-txt">{PREGUNTA[tipo]}</p>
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

            {paso === 1 && persona && m && (
              <>
                {ficha}
                {m.tipo === 'edit' && <FormInformacion c={persona} f={m.datos} errores={visibles} cambiar={campo<CapturaInformacion>()} />}
                {m.tipo === 'pue' && (
                  <FormPuesto
                    c={persona}
                    f={m.datos}
                    errores={visibles}
                    colaboradores={colaboradores}
                    cambiar={(k, v) => cambiarCon<CapturaPuesto>((d) => cambiarPuesto(d, k, v, persona, colaboradores))}
                  />
                )}
                {m.tipo === 'com' && (
                  <FormComision
                    c={persona}
                    f={m.datos}
                    errores={visibles}
                    hoy={hoy}
                    cambiar={(k, v) => {
                      campo<CapturaComision>()(k, v);
                      if (k === 'modo') setIntentado(false);
                    }}
                  />
                )}
                {m.tipo === 'baja' && <FormBaja c={persona} f={m.datos} errores={visibles} cambiar={campo<CapturaBaja>()} />}
                {visibles._ && (
                  <span className="fe" role="alert">
                    {visibles._}
                  </span>
                )}
              </>
            )}

            {paso === 2 && persona && m && (
              <>
                {ficha}
                <h3 className="disp mv-ct">{esBaja ? 'Confirma la baja' : 'Revisa el movimiento antes de aplicarlo'}</h3>
                <ul className="mv-diff">
                  {cambios.map((d, i) => (
                    <li key={d.etiqueta} style={{ animationDelay: `${i * 0.05}s` }}>
                      <span className="lb">{d.etiqueta}</span>
                      <s>{d.antes}</s>
                      <b>{d.despues}</b>
                    </li>
                  ))}
                </ul>
                {contexto.length > 0 && (
                  <dl className="mv-ctx">
                    {contexto.map((x) => (
                      <div key={x.k}>
                        <dt>{x.k}</dt>
                        <dd>{x.v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {esBaja && (
                  <div className="mv-crit big">
                    <span className="mv-crit-ic" aria-hidden="true">
                      !
                    </span>
                    <div className="min-w-0 flex-1">
                      <b>Esta acción no se puede deshacer desde aquí.</b>
                      <span>Para confirmar, escribe el número de empleado del colaborador.</span>
                      <label className={`mv-conf${confirmada ? ' ok' : errorConfirmacion ? ' err' : ''}`}>
                        <span className="num">N.º</span>
                        <input
                          className="num"
                          inputMode="numeric"
                          maxLength={10}
                          placeholder={persona.numero}
                          aria-label={`Escribe ${persona.numero} para confirmar la baja`}
                          aria-invalid={errorConfirmacion}
                          value={confirmacion}
                          onChange={(e) => setConfirmacion(e.target.value.replace(/\D/g, ''))}
                        />
                      </label>
                      {errorConfirmacion && (
                        <span className="fe lt" role="alert">
                          El número no coincide. Escribe {persona.numero} para confirmar la baja.
                        </span>
                      )}
                    </div>
                  </div>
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
              <button
                className={`pill-btn lg mv-next${esBaja && paso === 2 ? ' red' : ''}`}
                type="button"
                onClick={() => void continuar()}
                disabled={aplicando || (esBaja && paso === 2 && !confirmada)}
                aria-busy={aplicando}
              >
                {aplicando && <span className="og-spin" aria-hidden="true" />}
                {paso === 2 ? (aplicando ? 'Aplicando…' : esBaja ? 'Confirmar baja' : 'Aplicar movimiento') : 'Continuar'}
              </button>
            )}
          </footer>
        </div>
      </div>
    </Capa>
  );
}
