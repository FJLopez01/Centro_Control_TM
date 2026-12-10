import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, MapPin, X } from 'lucide-react';
import { Capa } from '../../../componentes/Capa';
import { useDialogo } from '../../../componentes/useDialogo';
import { useServicios } from '../../../servicios/ServiciosContexto';
import { COLOR_DENOMINACION, COORDINACION_PROPIA, PASOS_ALTA, PUESTOS, coordinacion, direccion } from '../catalogos';
import { aplicarCambio, formularioVacio, validarPaso } from '../reglas';
import type { Colaborador, ErroresAlta, FormularioAlta } from '../tipos';
import { PasoExpediente } from './PasoExpediente';
import { PasoIdentificacion } from './PasoIdentificacion';
import { PasoLaboral } from './PasoLaboral';
import { PasoOrganizacion } from './PasoOrganizacion';

interface Props {
  readonly colaboradores: readonly Colaborador[];
  readonly alCerrar: () => void;
  readonly alGuardar: (c: Colaborador) => void;
  /** Datos precargados, p. ej. el puesto y la plaza elegidos en el organigrama. */
  readonly inicial?: Partial<FormularioAlta> | undefined;
}

const PASOS_CON_VALIDACION = 3;

/** Alta de colaborador en 4 pasos con validación por paso y confirmación antes de descartar. */
export function ModalAlta({ colaboradores, alCerrar, alGuardar, inicial }: Props) {
  const { colaboradores: servicio } = useServicios();
  const [f, setF] = useState<FormularioAlta>(() => ({ ...formularioVacio(), ...inicial }));
  const [paso, setPaso] = useState(0);
  const [intentados, setIntentados] = useState<ReadonlySet<number>>(new Set());
  const [sucio, setSucio] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [sacudidas, setSacudidas] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [errorServidor, setErrorServidor] = useState('');
  const dialogo = useRef<HTMLDivElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);
  const descartar = useRef<HTMLButtonElement>(null);

  const hoy = new Date();
  const validar = (i: number) => validarPaso(i, f, colaboradores, hoy);
  const erroresPaso = validar(paso);
  const visibles: ErroresAlta = intentados.has(paso) ? erroresPaso : {};
  const nErrores = Object.keys(visibles).length;

  function pedirCierre() {
    if (guardando) return;
    if (confirmar) return setConfirmar(false);
    if (sucio) return setConfirmar(true);
    alCerrar();
  }
  useDialogo(dialogo, pedirCierre);

  // Al cambiar de paso: el cuerpo vuelve arriba y el foco pasa al primer campo.
  useEffect(() => {
    if (cuerpo.current) cuerpo.current.scrollTop = 0;
    cuerpo.current?.querySelector<HTMLElement>('input:not(.sr), select, button')?.focus({ preventScroll: true });
  }, [paso]);
  // Tras un intento fallido: foco en el primer campo con error.
  useEffect(() => {
    if (!sacudidas) return;
    cuerpo.current?.querySelector<HTMLElement>('[aria-invalid="true"], .fl.err button, .fl.err input')?.focus();
  }, [sacudidas]);
  useEffect(() => {
    if (confirmar) descartar.current?.focus();
  }, [confirmar]);

  function cambiar<K extends keyof FormularioAlta>(campo: K, valor: FormularioAlta[K]) {
    setF((actual) => aplicarCambio(actual, campo, valor, colaboradores));
    setSucio(true);
    setConfirmar(false);
    setErrorServidor('');
  }

  /** Avanza validando cada paso intermedio; se detiene en el primero con errores. */
  function irA(destino: number) {
    if (destino <= paso) {
      setPaso(destino);
      setConfirmar(false);
      return;
    }
    for (let i = paso; i < Math.min(destino, PASOS_CON_VALIDACION); i++) {
      if (Object.keys(validar(i)).length) {
        setIntentados((s) => new Set(s).add(i));
        setPaso(i);
        setSacudidas((n) => n + 1);
        return;
      }
    }
    setPaso(destino);
    setConfirmar(false);
  }

  async function guardar() {
    for (let i = 0; i < PASOS_CON_VALIDACION; i++) {
      if (Object.keys(validar(i)).length) {
        setIntentados((s) => new Set(s).add(i));
        setPaso(i);
        setSacudidas((n) => n + 1);
        return;
      }
    }
    setGuardando(true);
    const r = await servicio.registrar(f).catch(() => ({ ok: false as const, mensaje: 'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.' }));
    setGuardando(false);
    if (r.ok) alGuardar(r.colaborador);
    else setErrorServidor(r.mensaje);
  }

  // Vista previa de la credencial
  const [fondo, texto] = f.denominacion ? COLOR_DENOMINACION[f.denominacion] : ['#E7E4DE', '#5E5A63'];
  const co = coordinacion(f.coordinacion);
  const nombre = [f.nombre, f.apellidoPaterno, f.apellidoMaterno].filter(Boolean).join(' ');
  const ini = ((f.nombre.charAt(0) || '') + (f.apellidoPaterno.charAt(0) || '')).toUpperCase();
  const puesto = f.puesto ? `${PUESTOS[f.puesto]?.nombre ?? ''}${f.plaza ? ` · ${f.plaza}` : ''}` : f.puestoOrigen;
  const estatus = !f.coordinacion
    ? { texto: 'Estatus', clase: 'none' }
    : f.coordinacion === COORDINACION_PROPIA
      ? { texto: 'Activo · CGOFP', clase: 'act' }
      : { texto: `Comisionado · de ${co?.clave ?? f.coordinacion}`, clase: 'com' };

  const propsPaso = { f, errores: visibles, cambiar, colaboradores };
  const titulo = PASOS_ALTA[paso]?.titulo ?? '';

  return (
    <Capa>
      <div className="ov dark" aria-hidden="true" />
      <div className="md-wrap">
        <div
          ref={dialogo}
          className={`md${sacudidas ? (sacudidas % 2 ? ' shk1' : ' shk2') : ''}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="md-title"
          aria-describedby="md-paso"
        >
          <aside className="md-rail">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-extrabold tracking-[.14em] uppercase opacity-80">Alta en el directorio</span>
              <h2 id="md-title" className="disp m-0 text-[34px] leading-[.95] font-extrabold tracking-[-.03em]">
                Nuevo
                <br />
                Colaborador
              </h2>
            </div>
            <ol className="md-steps">
              {PASOS_ALTA.map((p, i) => {
                const conErrores = i < PASOS_CON_VALIDACION && Object.keys(validar(i)).length > 0;
                const clase = [i === paso ? 'on' : '', i < paso && !conErrores ? 'done' : '', intentados.has(i) && conErrores ? 'bad' : ''].join(' ').trim();
                return (
                  <li key={p.titulo}>
                    <button className={clase} type="button" aria-current={i === paso ? 'step' : undefined} onClick={() => irA(i)}>
                      <span className="sn disp">{i < paso && !conErrores ? <Check size={15} strokeWidth={3} aria-label="completo" /> : i + 1}</span>
                      <span className="sl">
                        <b>{p.titulo}</b>
                        <small>{p.detalle}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="md-pv" aria-label="Vista previa de la credencial">
              <span className="pv-k">Vista previa</span>
              <div className="pv">
                <span className="cr-den" style={{ background: fondo, color: texto }}>
                  {f.denominacion || 'Denominación'}
                </span>
                <span className="pv-ph">{f.foto ? <img src={f.foto} alt="" /> : <span className="disp">{ini || '··'}</span>}</span>
                <span className="num text-xs font-bold text-tinta-3">N.º {f.numero || '—'}</span>
                <span className="disp text-center text-[17px] leading-[1.1] font-bold">{nombre || 'Nombre del colaborador'}</span>
                <span className={`st ${estatus.clase}`}>{estatus.texto}</span>
                <span className="text-center text-xs leading-[1.35] text-tinta-3">
                  {f.direccion ? direccion(f.direccion).corto : 'Dirección'} · {puesto || 'Puesto'}
                </span>
                <span className="cr-sede self-start text-xs">
                  <MapPin size={12} strokeWidth={2} aria-hidden="true" />
                  {f.sede || 'Sede'}
                </span>
              </div>
            </div>
          </aside>

          <div className="md-main">
            <div className="md-top">
              <div className="flex flex-col gap-0.5" id="md-paso">
                <span className="text-xs font-extrabold tracking-[.12em] text-col uppercase">Paso {paso + 1} de 4</span>
                <span className="disp text-[26px] font-bold tracking-[-.02em]">{titulo}</span>
              </div>
              <button className="x-btn" type="button" aria-label="Cerrar registro" onClick={pedirCierre}>
                <X size={18} strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>
            <div className="md-prog" role="progressbar" aria-label="Avance del alta" aria-valuemin={1} aria-valuemax={4} aria-valuenow={paso + 1}>
              <i style={{ width: `${(paso + 1) * 25}%` }} />
            </div>

            <div className="md-body" ref={cuerpo} key={paso}>
              {paso === 0 && <PasoIdentificacion {...propsPaso} />}
              {paso === 1 && <PasoLaboral {...propsPaso} />}
              {paso === 2 && <PasoOrganizacion {...propsPaso} />}
              {paso === 3 && <PasoExpediente {...propsPaso} />}
            </div>

            <div className="md-foot">
              {confirmar && (
                <div className="md-conf" role="alertdialog" aria-label="Confirmar descarte">
                  <span>¿Descartar este registro? Se perderán los datos capturados.</span>
                  <div className="flex gap-2">
                    <button className="pill-btn ghost bg-white/15! text-white!" type="button" onClick={() => setConfirmar(false)}>
                      Seguir editando
                    </button>
                    <button ref={descartar} className="pill-btn red" type="button" onClick={alCerrar}>
                      Descartar
                    </button>
                  </div>
                </div>
              )}
              {nErrores > 0 && (
                <span className="md-err" role="alert">
                  Revisa {nErrores === 1 ? '1 campo marcado' : `${nErrores} campos marcados`} en rojo.
                </span>
              )}
              {errorServidor && (
                <span className="md-err" role="alert">
                  {errorServidor}
                </span>
              )}
              <span className="flex-1" />
              {paso > 0 && (
                <button className="pill-btn ghost lg" type="button" onClick={() => irA(paso - 1)} disabled={guardando}>
                  Atrás
                </button>
              )}
              {paso < 3 ? (
                <button className="c-btn2" type="button" onClick={() => irA(paso + 1)}>
                  Siguiente
                  <span className="knob" aria-hidden="true">
                    <ArrowRight size={18} strokeWidth={2.4} />
                  </span>
                </button>
              ) : (
                <button className="c-btn2 go" type="button" onClick={() => void guardar()} disabled={guardando} aria-busy={guardando}>
                  {guardando ? 'Guardando…' : 'Guardar colaborador'}
                  <span className="knob" aria-hidden="true">
                    <Check size={18} strokeWidth={2.6} />
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </Capa>
  );
}
