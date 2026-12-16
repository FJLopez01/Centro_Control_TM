import { X } from 'lucide-react';
import { DIRECCIONES } from '../../colaboradores/catalogos';
import { iniciales } from '../../colaboradores/reglas';
import type { Colaborador } from '../../colaboradores/tipos';
import type { Evento } from '../reglasCalendario';
import {
  DIAS_SEMANA,
  DIAS_SEMANA_LARGOS,
  MESES,
  dia,
  diaSemana,
  diasDelMes,
  fechaLarga,
  fechaMedia,
  iso,
  primeroDeMes,
  rango,
  type MapaInhabiles,
} from '../reglas';

/** Color de la Dirección y su tinte claro para fondos. */
export function colorDe(c: Colaborador): { col: string; tinte: string } {
  const col = DIRECCIONES.find((d) => d.id === c.direccion)?.color ?? '#17161A';
  return { col, tinte: `color-mix(in srgb, ${col} 15%, #fff)` };
}

export const nombreCorto = (c: Colaborador) => `${c.nombre} ${c.apellidoPaterno}`;

const orden = (c: Colaborador) => DIRECCIONES.findIndex((d) => d.id === c.direccion);
const porDireccion = (x: Evento, y: Evento) => orden(x.persona) - orden(y.persona) || x.a - y.a;
const clase = (e: Evento) => `${e.estado}${e.periodo?.licencia ? ' lic' : ''}`;
const retraso = (i: number, paso: number, reducido: boolean) => ({ animationDelay: `${reducido ? 0 : (i * paso).toFixed(3)}s` });

interface Comunes {
  readonly eventos: readonly Evento[];
  readonly hoy: number;
  readonly inhabiles: MapaInhabiles;
  readonly reducido: boolean;
}

export function VistaSemana({ eventos, hoy, inhabiles, reducido, a, seleccionado, alElegir, fuera }: Comunes & {
  a: number;
  seleccionado: string;
  alElegir: (e: Evento) => void;
  fuera: ReadonlyMap<number, readonly Evento[]>;
}) {
  const dias = Array.from({ length: 7 }, (_, i) => {
    const n = a + i, h = inhabiles.get(iso(n));
    return { n, i, h, cls: `${n === hoy ? 'today ' : ''}${i > 4 ? 'we ' : ''}${h ? 'hol' : ''}` };
  });
  return (
    <section className="wk" aria-label="Vista semanal">
      <div className="wk-head">
        <span className="wk-corner">Colaborador</span>
        <div className="wk-days">
          {dias.map((d) => (
            <div key={d.n} className={`wk-d ${d.cls}`}>
              <small>{DIAS_SEMANA[d.i]}</small>
              <b className="disp num">{Number(iso(d.n).slice(8))}</b>
              <em className="num">{fuera.get(d.n)?.length ?? 0} fuera</em>
              {d.h && <span className="wk-hol">{d.h.nombre}</span>}
            </div>
          ))}
        </div>
      </div>
      <div className="wk-body">
        {[...eventos].sort(porDireccion).map((e, i) => {
          const { col, tinte } = colorDe(e.persona);
          const c0 = Math.max(e.a, a) - a + 1, c1 = Math.min(e.b, a + 6) - a + 2;
          const etiqueta = `${rango(e.inicio, e.fin)} · ${e.dias} d`;
          const nota = e.estado === 'pend' ? 'Cambio' : e.periodo?.licencia ? 'Reprogramar' : '';
          return (
            <div key={e.id} className="wk-r" style={retraso(Math.min(i, 20), 0.03, reducido)}>
              <div className="wk-who">
                <span className="og-av" style={{ background: col }}>{iniciales(e.persona)}</span>
                <span>
                  <b>{nombreCorto(e.persona)}</b>
                  <small>{e.persona.denominacion} · {e.persona.sede}</small>
                </span>
              </div>
              <div className="wk-track">
                <div className="wk-bg" aria-hidden="true">
                  {dias.map((d) => <i key={d.n} className={d.cls} />)}
                </div>
                <button
                  className={`wk-bar ${clase(e)}${e.a < a ? ' cl' : ''}${e.b > a + 6 ? ' cr' : ''}${seleccionado === e.id ? ' sel' : ''}`}
                  type="button"
                  style={{ gridColumn: `${c0} / ${c1}`, ['--c' as string]: col, ['--t' as string]: tinte }}
                  aria-label={`${nombreCorto(e.persona)} · ${etiqueta}${nota ? ` · ${nota}` : ''}`}
                  onClick={() => alElegir(e)}
                >
                  <span>{etiqueta}</span>
                  {nota && <em>{nota}</em>}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function VistaMes({ hoy, inhabiles, reducido, a, b, mes, fuera, diaAbierto, alAbrirDia, alElegir, alVerSemana }: Comunes & {
  a: number;
  b: number;
  mes: number;
  fuera: ReadonlyMap<number, readonly Evento[]>;
  diaAbierto: string;
  alAbrirDia: (f: string) => void;
  alElegir: (e: Evento) => void;
  alVerSemana: (f: string) => void;
}) {
  const celdas = [];
  for (let n = a; n <= b; n++) celdas.push(n);
  const abiertos = diaAbierto ? [...(fuera.get(dia(diaAbierto)) ?? [])].sort(porDireccion) : [];
  const festivoAbierto = diaAbierto ? inhabiles.get(diaAbierto) : undefined;
  return (
    <section className="mo" aria-label="Vista mensual">
      <div className="mo-dow" aria-hidden="true">
        {DIAS_SEMANA.map((d, i) => <span key={d} className={i > 4 ? 'we' : ''}>{d}</span>)}
      </div>
      <div className="mo-grid">
        {celdas.map((n) => {
          const f = iso(n), h = inhabiles.get(f);
          const lista = [...(fuera.get(n) ?? [])].sort(porDireccion);
          const segmentos = DIRECCIONES.map((d) => ({ c: d.color, n: lista.filter((e) => e.persona.direccion === d.id).length })).filter((s) => s.n);
          const cls = `${Number(f.slice(5, 7)) - 1 === mes ? '' : 'out '}${n === hoy ? 'today ' : ''}${diaSemana(n) > 4 ? 'we ' : ''}${h ? 'hol ' : ''}${diaAbierto === f ? 'open' : ''}`;
          return (
            <div key={n} className={`mo-c ${cls}`} style={retraso(Math.min(n - a, 41), 0.008, reducido)}>
              <button className="mo-n" type="button" onClick={() => alAbrirDia(f)} aria-label={`${fechaLarga(f)}${lista.length ? ` · ${lista.length} fuera` : ''}`} aria-expanded={diaAbierto === f}>
                <b className="num">{Number(f.slice(8))}</b>
                <em className="num">{lista.length || ''}</em>
              </button>
              {h && <span className={`mo-hol ${h.tipo}`}>{h.nombre}</span>}
              <div className="mo-chips">
                {lista.slice(0, 3).map((e) => {
                  const { col, tinte } = colorDe(e.persona);
                  return (
                    <button key={e.id} className={`mo-ch ${clase(e)}`} type="button" style={{ ['--c' as string]: col, ['--t' as string]: tinte }} onClick={() => alElegir(e)}>
                      {nombreCorto(e.persona)}
                    </button>
                  );
                })}
              </div>
              {lista.length > 3 && (
                <button className="mo-more" type="button" onClick={() => alAbrirDia(f)}>
                  +{lista.length - 3} más
                </button>
              )}
              <div className="mo-seg" aria-hidden="true">
                {segmentos.map((s) => <i key={s.c} style={{ width: `${((s.n / lista.length) * 100).toFixed(1)}%`, background: s.c }} />)}
              </div>
            </div>
          );
        })}
      </div>
      {diaAbierto && (
        <div className="mo-pop" role="dialog" aria-label={`${DIAS_SEMANA_LARGOS[diaSemana(dia(diaAbierto))]} ${fechaLarga(diaAbierto)}`} onKeyDown={(e) => e.key === 'Escape' && alAbrirDia(diaAbierto)}>
          <div className="mo-pop-h">
            <div>
              <small>{abiertos.length} {abiertos.length === 1 ? 'persona fuera' : 'personas fuera'}</small>
              <b className="disp">{DIAS_SEMANA_LARGOS[diaSemana(dia(diaAbierto))]} {fechaLarga(diaAbierto)}</b>
              {festivoAbierto && <span className="mo-hol lft" style={{ position: 'static' }}>{festivoAbierto.nombre}</span>}
            </div>
            <button className="x-btn" type="button" aria-label="Cerrar día" onClick={() => alAbrirDia(diaAbierto)} ref={(el) => el?.focus({ preventScroll: true })}>
              <X size={14} strokeWidth={2.6} aria-hidden="true" />
            </button>
          </div>
          <div className="mo-pop-l">
            {abiertos.map((e) => {
              const { col } = colorDe(e.persona);
              const dir = DIRECCIONES.find((d) => d.id === e.persona.direccion);
              return (
                <button key={e.id} className={`mo-pi ${clase(e)}`} type="button" onClick={() => alElegir(e)}>
                  <span className="og-av" style={{ background: col }}>{iniciales(e.persona)}</span>
                  <span>
                    <b>{nombreCorto(e.persona)}</b>
                    <small>{dir?.corto} · {e.persona.denominacion}</small>
                  </span>
                  <em>{rango(e.inicio, e.fin)}</em>
                </button>
              );
            })}
          </div>
          <button className="pill-btn ghost" type="button" onClick={() => alVerSemana(diaAbierto)}>
            Ver la semana completa
          </button>
        </div>
      )}
    </section>
  );
}

export function VistaAnio({ hoy, inhabiles, reducido, año, mesActual, fuera, alVerSemana, alVerMes }: Omit<Comunes, 'eventos'> & {
  año: number;
  mesActual: number;
  fuera: ReadonlyMap<number, readonly Evento[]>;
  alVerSemana: (f: string) => void;
  alVerMes: (f: string) => void;
}) {
  return (
    <section className="yr" aria-label="Vista anual">
      {MESES.map((nombre, m) => {
        const p = dia(primeroDeMes(año, m));
        let total = 0, pico = 0;
        const dias = Array.from({ length: diasDelMes(año, m) }, (_, k) => {
          const n = p + k, f = iso(n), h = inhabiles.get(f), lista = fuera.get(n) ?? [];
          total += lista.length;
          pico = Math.max(pico, lista.length);
          const cuenta = new Map<string, number>();
          for (const e of lista) cuenta.set(e.persona.direccion, (cuenta.get(e.persona.direccion) ?? 0) + 1);
          const top = [...cuenta].sort((x, y) => y[1] - x[1])[0]?.[0];
          const col = DIRECCIONES.find((d) => d.id === top)?.color;
          const alfa = lista.length >= 4 ? 95 : lista.length >= 2 ? 62 : 34;
          const titulo = `${fechaMedia(f)} · ${lista.length} fuera${h ? ` · ${h.nombre}` : ''}`;
          return (
            <button
              key={n}
              className={`yr-d ${h ? 'hol ' : ''}${n === hoy ? 'today ' : ''}${diaSemana(n) > 4 ? 'we' : ''}`}
              type="button"
              style={{ background: col ? `color-mix(in srgb, ${col} ${alfa}%, transparent)` : 'transparent' }}
              title={titulo}
              aria-label={titulo}
              onClick={() => alVerSemana(f)}
            />
          );
        });
        return (
          <div key={nombre} className={`yr-m ${m === mesActual ? 'cur' : ''}`} style={retraso(m, 0.04, reducido)}>
            <button className="yr-h" type="button" onClick={() => alVerMes(primeroDeMes(año, m))}>
              <b className="disp">{nombre[0]?.toUpperCase()}{nombre.slice(1)}</b>
              <span><b className="num">{total}</b> días-persona</span>
            </button>
            <div className="yr-dow" aria-hidden="true">
              {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i}>{d}</span>)}
            </div>
            <div className="yr-g">
              {Array.from({ length: diaSemana(p) }, (_, i) => <span key={`v${i}`} className="yr-d pad" aria-hidden="true" />)}
              {dias}
            </div>
            <small className="yr-pk">Pico del mes · <b className="num">{pico}</b> personas el mismo día</small>
          </div>
        );
      })}
    </section>
  );
}
