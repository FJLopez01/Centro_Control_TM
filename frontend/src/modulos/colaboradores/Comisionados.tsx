import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Plus, Search, X } from 'lucide-react';
import { Aviso } from '../../componentes/Aviso';
import { useTituloDocumento } from '../../componentes/TituloDocumento';
import { useMenosMovimiento, useTemporizadores } from '../../utilidades/movimiento';
import { SEDES, coordinacion } from './catalogos';
import {
  FILTROS_COMISIONADOS,
  FILTROS_VIGENCIA,
  conteoComisionados,
  coordinacionesEn,
  filtrarComisionados,
  resumen,
  type FiltroVigencia,
  modosDisponibles,
  type FiltrosComisionados,
  type ModoComision,
  type Pestana,
} from './comisiones';
import { Expediente } from './Expediente';
import { FilaComisionado } from './FilaComisionado';
import { MenuFiltro } from './MenuFiltro';
import { hoyIso } from './reglas';
import type { Colaborador } from './tipos';
import { useColaboradores } from './useColaboradores';
import { ModalAlta } from './alta/ModalAlta';
import { ModalMovimiento } from './movimiento/ModalMovimiento';
import { avisoMovimiento, type CapturaMovimiento } from './reglasMovimientos';
import './colaboradores.css';
import './movimiento/flujo.css';
import './comisionados.css';

/** Al enviar en comisión solo se elige personal propio activo sin una comisión en curso. */
const enviable = (c: Colaborador) => modosDisponibles(c).includes('enviar');

/** Parámetros de la URL: pestaña y filtros sobreviven a recargas y al botón Atrás. */
const PARAM = { pestana: 'vista', busqueda: 'q', coordinacion: 'co', sede: 'sede', vigencia: 'vig' } as const;
const VIGENCIAS = FILTROS_VIGENCIA.map((v) => v.valor);

function leerFiltros(p: URLSearchParams): FiltrosComisionados {
  const vig = p.get(PARAM.vigencia) as FiltroVigencia | null;
  return {
    pestana: p.get(PARAM.pestana) === 'env' ? 'env' : 'rec',
    busqueda: p.get(PARAM.busqueda) ?? '',
    coordinacion: p.get(PARAM.coordinacion) ?? '',
    sede: p.get(PARAM.sede) ?? '',
    vigencia: vig && VIGENCIAS.includes(vig) ? vig : 'act',
  };
}

const PESTANAS: readonly { valor: Pestana; titulo: string; descripcion: string }[] = [
  { valor: 'rec', titulo: 'Recibidos', descripcion: 'De otras coordinaciones, reforzando a CGOFP' },
  { valor: 'env', titulo: 'Enviados', descripcion: 'De CGOFP, apoyando a otras coordinaciones' },
];

interface Gestion {
  readonly colaboradorId: string | null;
  readonly modo: ModoComision | null;
}

export function Comisionados() {
  useTituloDocumento('Comisionados · Colaboradores');
  const { estado, reintentar, agregar, reemplazar } = useColaboradores();
  const [params, setParams] = useSearchParams();
  const reducido = useMenosMovimiento();
  const despues = useTemporizadores();
  const hoy = hoyIso(new Date());

  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const [gestion, setGestion] = useState<Gestion | null>(null);
  const [altaAbierta, setAltaAbierta] = useState(false);
  const [nuevoId, setNuevoId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const filtros = useMemo(() => leerFiltros(params), [params]);

  // La fila recién gestionada puede cambiar de lugar al reordenarse: se lleva a la vista.
  useEffect(() => {
    if (!nuevoId) return;
    document.querySelector<HTMLElement>(`.cm-row[data-id="${nuevoId}"]`)?.scrollIntoView?.({ block: 'nearest', behavior: reducido ? 'auto' : 'smooth' });
  }, [nuevoId, reducido]);
  const lista = estado.fase === 'listo' ? estado.lista : [];
  const rec = filtros.pestana === 'rec';
  const resultado = useMemo(() => filtrarComisionados(lista, filtros, hoy), [lista, filtros, hoy]);
  const resumenes = useMemo(() => ({ rec: resumen(lista, 'rec', hoy), env: resumen(lista, 'env', hoy) }), [lista, hoy]);
  const neto = resumenes.rec.activos - resumenes.env.activos;
  const conteo = {
    coordinacion: conteoComisionados(lista, filtros, hoy, 'coordinacion'),
    sede: conteoComisionados(lista, filtros, hoy, 'sede'),
    vigencia: conteoComisionados(lista, filtros, hoy, 'vigencia'),
  };

  function filtrar(cambios: Partial<Record<keyof FiltrosComisionados, string>>) {
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(cambios) as [keyof FiltrosComisionados, string][]) {
          const omision = FILTROS_COMISIONADOS[k];
          if (v && v !== omision) n.set(PARAM[k], v);
          else n.delete(PARAM[k]);
        }
        return n;
      },
      { replace: true },
    );
  }
  const limpiar = () => filtrar({ busqueda: '', coordinacion: '', sede: '', vigencia: 'act' });
  /** Recibidos y Enviados se consultan por separado: cambiar de pestaña reinicia coordinación y sede. */
  const cambiarPestana = (p: Pestana) => filtrar({ pestana: p, coordinacion: '', sede: '' });

  function resaltar(c: Colaborador, texto: string) {
    setNuevoId(c.id);
    setAviso(`${texto} · ${c.nombre.split(' ')[0]} ${c.apellidoPaterno}`);
    despues(3200, () => setNuevoId(null));
    despues(4200, () => setAviso(null));
  }

  function alAplicar(c: Colaborador, _m: unknown, captura: CapturaMovimiento) {
    reemplazar(c);
    setGestion(null);
    resaltar(c, avisoMovimiento(captura));
  }

  function alGuardarAlta(c: Colaborador) {
    agregar(c);
    setAltaAbierta(false);
    if (c.estatus === 'com') filtrar({ pestana: 'rec', busqueda: '', coordinacion: '', sede: '', vigencia: 'act' });
    resaltar(c, c.estatus === 'com' ? 'Comisionado registrado · falta su vigencia' : 'Alta registrada en el directorio');
  }

  const nuevo = () => (rec ? setAltaAbierta(true) : setGestion({ colaboradorId: null, modo: 'enviar' }));
  const textoNuevo = rec ? 'Registrar comisionado recibido' : 'Enviar colaborador en comisión';
  const filtrando = Boolean(filtros.busqueda.trim() || filtros.coordinacion || filtros.sede || filtros.vigencia !== 'act');
  const etiquetaCo = rec ? 'Coordinación de origen' : 'Coordinación destino';

  const chips: { etiqueta: string; valor: string; quitar: () => void }[] = [];
  if (filtros.coordinacion) chips.push({ etiqueta: rec ? 'Origen' : 'Destino', valor: filtros.coordinacion, quitar: () => filtrar({ coordinacion: '' }) });
  if (filtros.sede) chips.push({ etiqueta: 'Sede', valor: filtros.sede, quitar: () => filtrar({ sede: '' }) });

  const expediente = seleccionado ? lista.find((c) => c.id === seleccionado) : undefined;
  const n = resultado.length;
  const cuenta = `${n} ${n === 1 ? (rec ? 'comisionado recibido' : 'comisionado enviado') : rec ? 'comisionados recibidos' : 'comisionados enviados'}`;

  return (
    <>
      <section className="cm-hero up d5" aria-label="Comisionados recibidos y enviados">
        <div className="cm-tiles" role="tablist" aria-label="Tipo de comisión">
          {PESTANAS.map((t) => {
            const on = filtros.pestana === t.valor;
            const r = resumenes[t.valor];
            return (
              <button key={t.valor} className={`cm-tile ${t.valor}${on ? ' on' : ''}`} type="button" role="tab" aria-selected={on} onClick={() => cambiarPestana(t.valor)}>
                <span className="cm-arr" aria-hidden="true">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 12h12" />
                    <path d="M10 6l6 6-6 6" />
                    <path d="M20.5 4v16" />
                  </svg>
                </span>
                <span className="cm-tile-t">
                  <small>Comisionados</small>
                  <b className="disp">{t.titulo}</b>
                  <span>{t.descripcion}</span>
                </span>
                <span className="cm-tile-n disp num">{estado.fase === 'listo' ? r.activos : '—'}</span>
                <span className="cm-tile-s">
                  <em>
                    {r.porVencer} por vencer · {r.vencidas} {r.vencidas === 1 ? 'vencida' : 'vencidas'}
                  </em>
                  <em>{r.concluidas} concluidas</em>
                </span>
              </button>
            );
          })}
        </div>
        <div className="cm-net" aria-label="Saldo neto de comisiones">
          <b className="disp num">{estado.fase === 'listo' ? `${neto > 0 ? '+' : ''}${neto}` : '—'}</b>
          <span>{neto === 0 ? 'Saldo neto equilibrado' : neto > 0 ? 'Saldo neto a favor de CGOFP' : 'Saldo neto en contra de CGOFP'}</span>
          <small>Recibidos activos menos enviados activos. Las dos listas se consultan siempre por separado.</small>
        </div>
      </section>

      <section className={`c-fbar dx-bar cm-bar ${filtros.pestana} up d5`} aria-label="Controles de comisionados">
        <div className="c-frow">
          <label className="dx-q">
            <Search size={18} strokeWidth={2.2} color="#5E5A63" aria-hidden="true" />
            <input
              type="search"
              placeholder={rec ? 'Buscar por nombre, N.º, coordinación de origen u oficio…' : 'Buscar por nombre, N.º, puesto, coordinación destino u oficio…'}
              aria-label="Buscar comisionados"
              value={filtros.busqueda}
              onChange={(e) => filtrar({ busqueda: e.target.value })}
            />
            {filtros.busqueda && (
              <button type="button" aria-label="Borrar búsqueda" onClick={() => filtrar({ busqueda: '' })}>
                <X size={12} strokeWidth={2.6} aria-hidden="true" />
              </button>
            )}
          </label>
          <MenuFiltro
            key={`co-${filtros.pestana}`}
            etiqueta={etiquetaCo}
            todas="Todas"
            valor={filtros.coordinacion}
            total={conteo.coordinacion.get('') ?? 0}
            opciones={coordinacionesEn(lista, filtros.pestana).map((k) => ({ valor: k, etiqueta: coordinacion(k)?.clave ?? k, cantidad: conteo.coordinacion.get(k) ?? 0 }))}
            alElegir={(v) => filtrar({ coordinacion: v })}
          />
          <MenuFiltro
            etiqueta="Sede"
            todas="Todas"
            valor={filtros.sede}
            total={conteo.sede.get('') ?? 0}
            opciones={SEDES.map((s) => ({ valor: s, etiqueta: s, cantidad: conteo.sede.get(s) ?? 0 }))}
            alElegir={(v) => filtrar({ sede: v })}
          />
          <button className="dx-new cm-new" type="button" onClick={nuevo} disabled={estado.fase !== 'listo'}>
            <span className="pl" aria-hidden="true">
              <Plus size={16} strokeWidth={2.6} />
            </span>
            {textoNuevo}
          </button>
        </div>
        <div className="c-frow justify-between">
          <div className="dx-st cm-st-f" role="group" aria-label="Filtrar por vigencia">
            {FILTROS_VIGENCIA.map((v) => {
              const on = filtros.vigencia === v.valor;
              return (
                <button key={v.valor} className={`${v.valor}${on ? ' on' : ''}`} type="button" aria-pressed={on} onClick={() => filtrar({ vigencia: v.valor })}>
                  <i aria-hidden="true" />
                  {v.etiqueta}
                  <em>{conteo.vigencia.get(v.valor) ?? 0}</em>
                </button>
              );
            })}
          </div>
          <div className="c-crit" aria-live="polite">
            <span className="dx-count num">{cuenta}</span>
            {chips.map((ch) => (
              <span key={ch.etiqueta} className="chip">
                <small>{ch.etiqueta}</small>
                {ch.valor}
                <button type="button" aria-label={`Quitar filtro ${ch.etiqueta}`} onClick={ch.quitar}>
                  <X size={12} strokeWidth={2.6} aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </section>

      {estado.fase === 'cargando' && (
        <section className="cm-list" aria-busy="true" aria-label="Cargando comisionados">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="sk cm-sk" style={{ animationDelay: `${i * 0.1}s` }} />
          ))}
        </section>
      )}

      {estado.fase === 'error' && (
        <section className="empty" role="alert">
          <span className="eo" aria-hidden="true" />
          <span className="text-[12.5px] font-extrabold tracking-[.14em] uppercase text-[#B9BBF7]">Sin conexión</span>
          <h2 className="disp m-0 max-w-[640px] text-[clamp(34px,4vw,56px)] leading-[.95] font-extrabold tracking-[-.03em]">No se pudieron cargar los comisionados.</h2>
          <p className="m-0 max-w-[560px] text-base leading-[1.55] text-white/80">Revisa tu conexión y vuelve a intentarlo.</p>
          <button className="btn-w mt-2.5" type="button" onClick={reintentar}>
            Reintentar
          </button>
        </section>
      )}

      {estado.fase === 'listo' && n > 0 && (
        <section className={`cm-list ${filtros.pestana}`} aria-label={cuenta}>
          <div className="cm-head" aria-hidden="true">
            <span>Colaborador</span>
            <span>{rec ? 'Coordinación de origen' : 'Origen en CGOFP'}</span>
            <span>{rec ? 'Laboran en CGOFP' : 'Coordinación destino'}</span>
            <span>Vigencia</span>
            <span>Estatus</span>
            <span />
          </div>
          {resultado.map((c, i) => (
            <FilaComisionado
              key={c.id}
              colaborador={c}
              recibido={rec}
              hoy={hoy}
              indice={reducido ? 0 : i}
              nuevo={c.id === nuevoId}
              alAbrir={(x) => setSeleccionado(x.id)}
              alGestionar={(x, modo) => setGestion({ colaboradorId: x.id, modo })}
            />
          ))}
        </section>
      )}

      {estado.fase === 'listo' && n === 0 && (
        <section className="empty" aria-live="polite">
          <span className="eo" aria-hidden="true" />
          <span className="ew" aria-hidden="true">
            0
          </span>
          <span className="text-[12.5px] font-extrabold tracking-[.14em] uppercase text-[#B9BBF7]">Sin comisionados</span>
          <h2 className="disp m-0 max-w-[680px] text-[clamp(34px,4vw,56px)] leading-[.95] font-extrabold tracking-[-.03em]">
            {filtrando ? 'Ningún comisionado coincide.' : rec ? 'Hoy no hay comisionados recibidos.' : 'Hoy no hay comisionados enviados.'}
          </h2>
          <p className="m-0 max-w-[580px] text-base leading-[1.55] text-white/80">
            {filtrando
              ? 'Revisa la búsqueda o quita alguno de los filtros. Recibidos y Enviados se consultan por separado.'
              : rec
                ? 'Cuando otra coordinación comisione personal a CGOFP, aparecerá aquí con su vigencia.'
                : 'Cuando envíes a alguien de CGOFP a otra coordinación, aparecerá aquí con su vigencia.'}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            {filtrando && (
              <button className="btn-w" type="button" onClick={limpiar}>
                Limpiar filtros
              </button>
            )}
            <button className="btn-w bg-col! text-white!" type="button" onClick={nuevo}>
              {textoNuevo}
            </button>
          </div>
        </section>
      )}

      {expediente && <Expediente colaborador={expediente} alCerrar={() => setSeleccionado(null)} />}
      {gestion && (
        <ModalMovimiento
          tipo="com"
          colaboradores={lista}
          colaboradorId={gestion.colaboradorId}
          modoComision={gestion.modo ?? undefined}
          elegible={enviable}
          hoy={hoy}
          alCerrar={() => setGestion(null)}
          alAplicar={alAplicar}
        />
      )}
      {altaAbierta && <ModalAlta colaboradores={lista} alCerrar={() => setAltaAbierta(false)} alGuardar={alGuardarAlta} />}
      {aviso && <Aviso texto={aviso} />}
    </>
  );
}
