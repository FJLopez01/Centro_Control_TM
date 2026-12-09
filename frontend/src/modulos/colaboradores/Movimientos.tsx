import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ArrowUpRight, History, Search, X } from 'lucide-react';
import { Aviso } from '../../componentes/Aviso';
import { useTituloDocumento } from '../../componentes/TituloDocumento';
import { fechaCorta } from '../../utilidades/formato';
import { useMenosMovimiento, useTemporizadores } from '../../utilidades/movimiento';
import { direccion } from './catalogos';
import { sumarDias } from './comisiones';
import { Expediente } from './Expediente';
import { ModalMovimiento } from './movimiento/ModalMovimiento';
import {
  ETIQUETA_REGISTRO,
  GRUPOS_BITACORA,
  avisoMovimiento,
  conteoBitacora,
  filtrarBitacora,
  grupoRegistro,
  indicadoresBitacora,
  notaAccion,
  puedeAplicar,
  type CapturaMovimiento,
  type FiltrosBitacora,
  type GrupoRegistro,
  type Movimiento,
  type TipoMovimiento,
} from './reglasMovimientos';
import { claseEstatus, etiquetaEstatus, hoyIso, iniciales, nombreCompleto, nombrePuesto, normalizar } from './reglas';
import type { Colaborador } from './tipos';
import { useBitacora } from './useBitacora';
import { useColaboradores } from './useColaboradores';
import './colaboradores.css';
import './movimiento/flujo.css';
import './movimientos.css';

const ACCIONES: readonly { tipo: TipoMovimiento; titulo: string; descripcion: string }[] = [
  { tipo: 'edit', titulo: 'Información personal', descripcion: 'Contacto, grado, escalón, matrícula y documentos del expediente.' },
  { tipo: 'pue', titulo: 'Puesto, adscripción y plaza', descripcion: 'Dirección, puesto del organigrama, plaza A1… y sede, con reglas de titular único y multiplaza.' },
  { tipo: 'com', titulo: 'Comisión', descripcion: 'Envía a otra coordinación, registra vigencia, prorroga o concluye.' },
  { tipo: 'baja', titulo: 'Dar de baja', descripcion: 'Motivo y fecha efectiva, con confirmación crítica.' },
];

/** Parámetros de la URL: el colaborador en foco y los filtros de la bitácora sobreviven a recargas. */
const PARAM = { foco: 'foco', tipo: 'tipo', busqueda: 'q', solo: 'solo' } as const;
const GRUPOS = GRUPOS_BITACORA.map((g) => g.valor);
const MAX_FILAS = 60;

export function Movimientos() {
  useTituloDocumento('Movimientos · Colaboradores');
  const { estado, reintentar, reemplazar } = useColaboradores();
  const bitacora = useBitacora();
  const [params, setParams] = useSearchParams();
  const reducido = useMenosMovimiento();
  const despues = useTemporizadores();
  const hoy = hoyIso(new Date());

  const [busquedaPersona, setBusquedaPersona] = useState('');
  const [flujo, setFlujo] = useState<{ tipo: TipoMovimiento; colaboradorId: string | null } | null>(null);
  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const [nuevoId, setNuevoId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const lista = estado.fase === 'listo' ? estado.lista : [];
  const porId = useMemo(() => new Map(lista.map((c) => [c.id, c])), [lista]);
  const foco = porId.get(params.get(PARAM.foco) ?? '');
  const filtros = useMemo<FiltrosBitacora>(() => {
    const tipo = params.get(PARAM.tipo) as GrupoRegistro | null;
    return {
      tipo: tipo && GRUPOS.includes(tipo) ? tipo : '',
      busqueda: params.get(PARAM.busqueda) ?? '',
      colaboradorId: foco && params.get(PARAM.solo) === '1' ? foco.id : '',
    };
  }, [params, foco]);

  function parametros(cambios: Partial<Record<keyof typeof PARAM, string>>) {
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(cambios) as [keyof typeof PARAM, string][]) {
          if (v) n.set(PARAM[k], v);
          else n.delete(PARAM[k]);
        }
        return n;
      },
      { replace: true },
    );
  }

  const resultados = useMemo(() => {
    const q = normalizar(busquedaPersona.trim());
    if (!q) return [];
    return lista.filter((c) => q.split(/\s+/).every((w) => normalizar([nombreCompleto(c), c.numero, c.curp, nombrePuesto(c)].join(' ')).includes(w))).slice(0, 6);
  }, [lista, busquedaPersona]);

  const movimientos = bitacora.estado.fase === 'listo' ? bitacora.estado.lista : [];
  const kpis = useMemo(() => indicadoresBitacora(movimientos, hoy), [movimientos, hoy]);
  const filtrados = useMemo(() => filtrarBitacora(movimientos, filtros, porId), [movimientos, filtros, porId]);
  const conteo = useMemo(() => conteoBitacora(movimientos, { ...filtros, tipo: '' }, porId), [movimientos, filtros, porId]);

  // El movimiento recién registrado se lleva a la vista y se resalta.
  useEffect(() => {
    if (!nuevoId) return;
    document.querySelector<HTMLElement>(`.mv-tl li[data-id="${nuevoId}"]`)?.scrollIntoView?.({ block: 'nearest', behavior: reducido ? 'auto' : 'smooth' });
  }, [nuevoId, reducido]);

  function enfocar(c: Colaborador) {
    parametros({ foco: c.id });
    setBusquedaPersona('');
  }

  function abrir(tipo: TipoMovimiento) {
    if (foco && !puedeAplicar(tipo, foco)) return;
    setFlujo({ tipo, colaboradorId: foco?.id ?? null });
  }

  function alAplicar(c: Colaborador, m: Movimiento, captura: CapturaMovimiento) {
    reemplazar(c);
    bitacora.agregar(m);
    setFlujo(null);
    // Se limpian los filtros que ocultarían el registro nuevo.
    parametros({ foco: c.id, tipo: '', busqueda: '' });
    setNuevoId(m.id);
    setAviso(`${avisoMovimiento(captura)} · ${c.nombre.split(' ')[0]} ${c.apellidoPaterno}`);
    despues(3200, () => setNuevoId(null));
    despues(4200, () => setAviso(null));
  }

  const cargando = estado.fase === 'cargando' || bitacora.estado.fase === 'cargando';
  const error = estado.fase === 'error' || bitacora.estado.fase === 'error';
  const visibles = filtrados.slice(0, MAX_FILAS);
  const filtrando = Boolean(filtros.tipo || filtros.busqueda.trim() || filtros.colaboradorId);
  const ayer = sumarDias(hoy, -1);
  const expediente = seleccionado ? porId.get(seleccionado) : undefined;
  const cuenta = `${filtrados.length} ${filtrados.length === 1 ? 'movimiento' : 'movimientos'}`;

  return (
    <>
      <section className="mv-top up d5" aria-label="Registrar un movimiento">
        <div className="mv-who">
          <span className="mv-k">Colaborador en foco</span>
          {!foco ? (
            <>
              <label className="dx-q mv-q">
                <Search size={18} strokeWidth={2.2} color="#5E5A63" aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Nombre, N.º de empleado o CURP…"
                  aria-label="Buscar colaborador"
                  value={busquedaPersona}
                  disabled={estado.fase !== 'listo'}
                  onChange={(e) => setBusquedaPersona(e.target.value)}
                />
                {busquedaPersona && (
                  <button type="button" aria-label="Borrar búsqueda" onClick={() => setBusquedaPersona('')}>
                    <X size={12} strokeWidth={2.6} aria-hidden="true" />
                  </button>
                )}
              </label>
              {resultados.length > 0 && (
                <div className="mv-res" role="listbox" aria-label="Resultados">
                  {resultados.map((c, i) => (
                    <button key={c.id} className="mv-pk" type="button" role="option" aria-selected={false} onClick={() => enfocar(c)} style={{ animationDelay: `${i * 0.03}s` }}>
                      <span className="og-av">{iniciales(c)}</span>
                      <span className="mv-pk-t">
                        <b>{nombreCompleto(c)}</b>
                        <small>
                          <span className="num">N.º {c.numero}</span> · {nombrePuesto(c) || '—'}
                        </small>
                      </span>
                      <span className={`st ${claseEstatus(c)}`}>{etiquetaEstatus(c)}</span>
                    </button>
                  ))}
                </div>
              )}
              {busquedaPersona.trim() && !resultados.length && <p className="mv-hint">Nadie coincide con esa búsqueda.</p>}
              <p className="mv-hint">Elige a alguien para revisar qué movimientos le aplican. También puedes empezar por el tipo de movimiento.</p>
            </>
          ) : (
            <>
              <div className="mv-fp" key={foco.id}>
                <span className="cm-ph lg">{foco.foto ? <img src={foco.foto} alt="" /> : <span className="disp">{iniciales(foco)}</span>}</span>
                <div className="mv-fp-t">
                  <b className="disp">{nombreCompleto(foco)}</b>
                  <span className="num">N.º {foco.numero}</span>
                  <span className={`st ${claseEstatus(foco)} self-start`}>{etiquetaEstatus(foco)}</span>
                </div>
              </div>
              <div className="mv-fp-r">
                <b>{nombrePuesto(foco) || '—'}</b>
                <span>
                  {direccion(foco.direccion).corto} · {foco.sede}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="pill-btn og-w" type="button" onClick={() => setSeleccionado(foco.id)}>
                  Ver expediente
                </button>
                <button className="pill-btn og-gw" type="button" onClick={() => parametros({ foco: '', solo: '' })}>
                  Cambiar colaborador
                </button>
              </div>
            </>
          )}
          <div className="mv-kpis">
            {kpis.map((k) => (
              <div key={k.etiqueta}>
                <b className="disp num">{bitacora.estado.fase === 'listo' ? k.valor : '—'}</b>
                <span>{k.etiqueta}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mv-acts">
          {ACCIONES.map((a, i) => {
            const ok = !foco || puedeAplicar(a.tipo, foco);
            const nota = foco ? notaAccion(a.tipo, foco) : 'Elegirás al colaborador en el primer paso.';
            return (
              <button
                key={a.tipo}
                className={`mv-act ${a.tipo}${ok ? '' : ' dis'}`}
                type="button"
                aria-disabled={!ok}
                disabled={estado.fase !== 'listo'}
                onClick={() => abrir(a.tipo)}
                style={{ animationDelay: `${i * 0.06}s` }}
              >
                <span className="mv-n disp num">0{i + 1}</span>
                <span className="mv-go" aria-hidden="true">
                  <ArrowUpRight size={18} strokeWidth={2.4} />
                </span>
                <b className="disp">{a.titulo}</b>
                <span className="mv-d">{a.descripcion}</span>
                <em>{nota}</em>
              </button>
            );
          })}
        </div>
      </section>

      <section className="mv-log up d5" aria-label="Bitácora de movimientos">
        <div className="mv-log-h">
          <div className="flex flex-col gap-1">
            <span className="og-p-ey">Historial</span>
            <h2 className="disp">Bitácora de movimientos</h2>
          </div>
          <div className="c-frow gap-2!">
            <label className="dx-q mv-lq">
              <Search size={18} strokeWidth={2.2} color="#5E5A63" aria-hidden="true" />
              <input type="search" placeholder="Buscar en la bitácora…" aria-label="Buscar en la bitácora" value={filtros.busqueda} onChange={(e) => parametros({ busqueda: e.target.value })} />
              {filtros.busqueda && (
                <button type="button" aria-label="Borrar búsqueda en la bitácora" onClick={() => parametros({ busqueda: '' })}>
                  <X size={12} strokeWidth={2.6} aria-hidden="true" />
                </button>
              )}
            </label>
            {foco && (
              <button className={`og-cc-l${filtros.colaboradorId ? ' on' : ''}`} type="button" aria-pressed={Boolean(filtros.colaboradorId)} onClick={() => parametros({ solo: filtros.colaboradorId ? '' : '1' })}>
                Solo {foco.nombre.split(' ')[0]} {foco.apellidoPaterno}
              </button>
            )}
          </div>
        </div>
        <div className="c-frow justify-between!">
          <div className="dx-st mv-tys" role="group" aria-label="Filtrar por tipo de movimiento">
            {GRUPOS_BITACORA.map((g) => {
              const on = filtros.tipo === g.valor;
              return (
                <button key={g.valor || 'all'} className={`${g.valor || 'all'}${on ? ' on' : ''}`} type="button" aria-pressed={on} onClick={() => parametros({ tipo: g.valor })}>
                  <i aria-hidden="true" />
                  {g.etiqueta}
                  <em>{conteo.get(g.valor) ?? 0}</em>
                </button>
              );
            })}
          </div>
          <span className="dx-count num" aria-live="polite">
            {cargando ? '' : cuenta}
          </span>
        </div>

        {cargando && !error && (
          <div className="mv-tl" aria-busy="true" aria-label="Cargando bitácora">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="sk mv-sk" style={{ animationDelay: `${i * 0.1}s` }} />
            ))}
          </div>
        )}

        {error && (
          <div className="mv-empty" role="alert">
            <span className="mv-empty-ic" aria-hidden="true">
              <History size={24} strokeWidth={2.2} />
            </span>
            <b className="disp">No se pudo cargar la bitácora.</b>
            <span>Revisa tu conexión y vuelve a intentarlo.</span>
            <button
              className="pill-btn ghost"
              type="button"
              onClick={() => {
                if (estado.fase === 'error') reintentar();
                if (bitacora.estado.fase === 'error') bitacora.reintentar();
              }}
            >
              Reintentar
            </button>
          </div>
        )}

        {!cargando && !error && visibles.length === 0 && (
          <div className="mv-empty" aria-live="polite">
            <span className="mv-empty-ic" aria-hidden="true">
              <History size={24} strokeWidth={2.2} />
            </span>
            <b className="disp">{movimientos.length ? 'Ningún movimiento coincide.' : 'Aún no hay movimientos registrados.'}</b>
            <span>{movimientos.length ? 'Cambia el tipo, la búsqueda o el colaborador en foco.' : 'Cada alta, cambio, comisión o baja quedará registrada aquí con fecha, usuario y detalle.'}</span>
            {filtrando && (
              <button className="pill-btn ghost" type="button" onClick={() => parametros({ tipo: '', busqueda: '', solo: '' })}>
                Limpiar filtros
              </button>
            )}
          </div>
        )}

        {!cargando && !error && visibles.length > 0 && (
          <ol className="mv-tl" aria-label={cuenta}>
            {visibles.map((m, i) => {
              const c = porId.get(m.colaboradorId);
              const nuevoDia = i === 0 || visibles[i - 1]?.fecha !== m.fecha;
              const grupo = grupoRegistro(m.tipo);
              const clase = `${grupo}${m.tipo === 'concl' ? ' concl' : ''}`;
              const nombre = c ? nombreCompleto(c) : 'Colaborador';
              return (
                <li key={m.id} data-id={m.id} className={m.id === nuevoId ? 'new' : undefined} style={{ animationDelay: `${reducido ? 0 : Math.min(i, 16) * 0.035}s` }}>
                  {nuevoDia && <span className="mv-day">{m.fecha === hoy ? 'Hoy' : m.fecha === ayer ? 'Ayer' : fechaCorta(m.fecha)}</span>}
                  <button className="mv-row" type="button" onClick={() => c && setSeleccionado(c.id)} aria-label={`${ETIQUETA_REGISTRO[m.tipo]} · ${nombre} · ${m.detalle}`}>
                    <span className="mv-time num">{m.hora}</span>
                    <span className={`mv-dot ${clase}`} aria-hidden="true" />
                    <span className={`mv-t ${clase}`}>{ETIQUETA_REGISTRO[m.tipo]}</span>
                    <span className="mv-p">
                      <span className="og-av">{c ? iniciales(c) : '?'}</span>
                      <span>
                        <b>{nombre}</b>
                        <small className="num">N.º {c?.numero ?? '—'}</small>
                      </span>
                    </span>
                    <span className="mv-det">{m.detalle}</span>
                    <span className="mv-u">
                      <small>{m.usuario}</small>
                      <em>Aplicado</em>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        {filtrados.length > MAX_FILAS && <p className="og-tip text-center">Se muestran los {MAX_FILAS} movimientos más recientes. Afina la búsqueda para ver otros.</p>}
      </section>

      {expediente && <Expediente colaborador={expediente} alCerrar={() => setSeleccionado(null)} />}
      {flujo && (
        <ModalMovimiento
          tipo={flujo.tipo}
          colaboradores={lista}
          colaboradorId={flujo.colaboradorId}
          hoy={hoy}
          alCerrar={() => setFlujo(null)}
          alAplicar={alAplicar}
        />
      )}
      {aviso && <Aviso texto={aviso} />}
    </>
  );
}
