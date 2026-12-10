import { useId, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { ChevronDown, X } from 'lucide-react';
import { Cifra } from '../../componentes/Cifra';
import { useTituloDocumento } from '../../componentes/TituloDocumento';
import { formatoEntero } from '../../utilidades/formato';
import { useMenosMovimiento } from '../../utilidades/movimiento';
import { DIRECCIONES, coordinacion, type Denominacion } from './catalogos';
import { MenuFiltro } from './MenuFiltro';
import {
  COLOR_CONTRATO,
  COLOR_DENOMINACION_TABLERO,
  COLOR_TIPO,
  DESCRIPCION_TIPO,
  DIMENSIONES,
  FILTROS_TABLERO,
  NOMBRE_DIMENSION,
  VALORES,
  calcularTablero,
  etiquetaValor,
  filtrosActivos,
  porcentaje,
  type DimensionTablero,
  type FiltrosTablero,
  type Reparto,
} from './tablero';
import { useColaboradores } from './useColaboradores';
import './colaboradores.css';
import './dashboard.css';

/** Parámetros de la URL: los criterios del tablero sobreviven a recargas y se pueden compartir. */
const PARAM: Readonly<Record<DimensionTablero, string>> = { direccion: 'dir', sede: 'sede', genero: 'gen', contrato: 'con', tipo: 'tipo', denominacion: 'den' };
/** Criterios que solo se eligen haciendo clic en los desgloses (se marcan distinto en los chips). */
const CRUZADOS: readonly DimensionTablero[] = ['contrato', 'tipo', 'denominacion'];
const RADIO = 52;
const CIRCUNFERENCIA = 2 * Math.PI * RADIO;

function leerFiltros(p: URLSearchParams): FiltrosTablero {
  const f = { ...FILTROS_TABLERO };
  for (const d of DIMENSIONES) {
    const v = p.get(PARAM[d]) ?? '';
    f[d] = VALORES[d].includes(v) ? v : '';
  }
  return f;
}

const pct = (n: number, total: number) => `${porcentaje(n, total)}%`;

export function Dashboard() {
  useTituloDocumento('Dashboard · Colaboradores');
  const { estado, reintentar } = useColaboradores();
  const [params, setParams] = useSearchParams();
  const reducido = useMenosMovimiento();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  const lista = estado.fase === 'listo' ? estado.lista : [];
  const t = useMemo(() => calcularTablero(lista, filtros), [lista, filtros]);
  const activos = filtrosActivos(filtros);

  function filtrar(cambios: Partial<Record<DimensionTablero, string>>) {
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        for (const [d, v] of Object.entries(cambios) as [DimensionTablero, string][]) {
          if (v) n.set(PARAM[d], v);
          else n.delete(PARAM[d]);
        }
        return n;
      },
      { replace: true },
    );
  }
  const alternar = (d: DimensionTablero, v: string) => filtrar({ [d]: filtros[d] === v ? '' : v });
  const limpiar = () => filtrar({ ...FILTROS_TABLERO });

  /** Clases de una fila de desglose: elegida, atenuada (hay otra elegida) o en cero. */
  const clase = (d: DimensionTablero, v: string, n: number) => `${filtros[d] === v ? 'on' : filtros[d] ? 'dim' : ''}${n ? '' : ' zero'}`;
  const cant = (d: DimensionTablero, v: string) => t.por[d].get(v) ?? 0;
  const retraso = (i: number, paso: number) => ({ animationDelay: `${reducido ? 0 : i * paso}s` });

  const criterios = activos.map((d) => `${NOMBRE_DIMENSION[d]}: ${etiquetaValor(d, filtros[d])}`).join(' · ') || 'Toda la Coordinación';

  // Desgloses
  const maxDir = Math.max(1, ...VALORES.direccion.map((v) => cant('direccion', v)));
  const sedes = [...VALORES.sede].sort((a, b) => cant('sede', b) - cant('sede', a) || a.localeCompare(b));
  const maxSede = Math.max(1, ...sedes.map((v) => cant('sede', v)));
  const dens = [...VALORES.denominacion].sort((a, b) => cant('denominacion', b) - cant('denominacion', a) || a.localeCompare(b));
  const maxDen = Math.max(1, ...dens.map((v) => cant('denominacion', v)));
  let acumulado = 0;
  const anillo = VALORES.contrato.map((v) => {
    const n = cant('contrato', v);
    const largo = t.total.contrato ? (n / t.total.contrato) * CIRCUNFERENCIA : 0;
    const seg = { v, n, largo: Math.max(0, largo - (n && n < t.total.contrato ? 3 : 0)), desfase: -acumulado };
    acumulado += largo;
    return seg;
  });

  return (
    <div className="db">
      <section className="c-fbar up d5" aria-label="Filtros globales">
        <div className="c-frow">
          <span className="c-flab">Filtrar</span>
          <MenuFiltro
            etiqueta="Dirección"
            todas="Todas"
            valor={filtros.direccion}
            total={t.total.direccion}
            opciones={DIRECCIONES.map((d) => ({ valor: d.id, etiqueta: d.corto, cantidad: cant('direccion', d.id) }))}
            alElegir={(v) => filtrar({ direccion: v })}
          />
          <MenuFiltro
            etiqueta="Sede"
            todas="Todas"
            valor={filtros.sede}
            total={t.total.sede}
            opciones={VALORES.sede.map((s) => ({ valor: s, etiqueta: s, cantidad: cant('sede', s) }))}
            alElegir={(v) => filtrar({ sede: v })}
          />
          <MenuFiltro
            etiqueta="Género"
            todas="Todos"
            valor={filtros.genero}
            total={t.total.genero}
            opciones={VALORES.genero.map((g) => ({ valor: g, etiqueta: etiquetaValor('genero', g), cantidad: cant('genero', g) }))}
            alElegir={(v) => filtrar({ genero: v })}
          />
        </div>
        <div className="c-crit" aria-live="polite">
          <span className="font-bold text-[#17161A]">Criterios:</span>
          {!activos.length && <span>Toda la Coordinación, sin filtros. Haz clic en cualquier barra o categoría para cruzar la información.</span>}
          {activos.map((d) => (
            <span key={d} className={`chip${CRUZADOS.includes(d) ? ' x' : ''}`}>
              <small>{NOMBRE_DIMENSION[d]}</small>
              {etiquetaValor(d, filtros[d])}
              <button type="button" aria-label={`Quitar filtro ${NOMBRE_DIMENSION[d]}`} onClick={() => filtrar({ [d]: '' })}>
                <X size={12} strokeWidth={2.6} aria-hidden="true" />
              </button>
            </span>
          ))}
          {activos.length > 0 && (
            <button className="c-clear" type="button" onClick={limpiar}>
              <X size={14} strokeWidth={2.4} aria-hidden="true" />
              Limpiar filtros
            </button>
          )}
        </div>
      </section>

      {estado.fase === 'cargando' && (
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Cargando indicadores">
          <div className="kpis">
            <div className="sk hero h-[230px]" />
            <div className="sk h-[230px]" />
            <div className="sk h-[230px]" />
            <div className="sk h-[230px]" />
          </div>
          <div className="bento">
            <div className="sk s7 h-[340px]" />
            <div className="sk s5 h-[340px]" />
          </div>
        </div>
      )}

      {estado.fase === 'error' && (
        <section className="empty" role="alert">
          <span className="eo" aria-hidden="true" />
          <span className="text-[12.5px] font-extrabold tracking-[.14em] uppercase text-[#B9BBF7]">Sin conexión</span>
          <h2 className="disp m-0 max-w-[640px] text-[clamp(34px,4vw,56px)] leading-[.95] font-extrabold tracking-[-.03em]">No se pudieron cargar los indicadores.</h2>
          <p className="m-0 max-w-[560px] text-base leading-[1.55] text-white/80">Revisa tu conexión y vuelve a intentarlo.</p>
          <button className="btn-w mt-2.5" type="button" onClick={reintentar}>
            Reintentar
          </button>
        </section>
      )}

      {estado.fase === 'listo' && (
        <>
          <section className="kpis" aria-label="Indicadores principales">
            <article className={`kpi k-hero${t.vigentes ? '' : ' zero'}`} style={retraso(1, 0.05)}>
              <span className="k-live">
                <i aria-hidden="true" />
                Plantilla vigente
              </span>
              <span className="k-l opacity-85">Colaboradores vigentes</span>
              <Cifra className="k-n num" valor={t.vigentes} />
              <span className="k-d">Fuerza laboral actual: activos en CGOFP + comisionados recibidos.</span>
              <div className="k-split" role="img" aria-label={`Activos ${pct(t.activos, t.vigentes)}, comisionados recibidos ${pct(t.recibidos, t.vigentes)}`}>
                <i style={{ width: `${porcentaje(t.activos, t.vigentes)}%`, background: '#fff' }} />
                <i style={{ width: `${porcentaje(t.recibidos, t.vigentes)}%`, background: '#B9BBF7' }} />
              </div>
              <div className="k-leg">
                <span>
                  Activos <b>{pct(t.activos, t.vigentes)}</b>
                </span>
                <span>
                  Recibidos <b>{pct(t.recibidos, t.vigentes)}</b>
                </span>
              </div>
            </article>
            <article className={`kpi k-act${t.vigentes ? '' : ' zero'}`} style={retraso(1, 0.12)}>
              <span className="k-l">Activos</span>
              <Cifra className="k-n num" valor={t.activos} />
              <span className="k-d">Personal propio adscrito directamente a CGOFP.</span>
              <div className="k-co">
                <i style={{ width: `${porcentaje(t.activos, t.vigentes)}%`, background: '#3A3FD1' }} />
              </div>
            </article>
            <KpiComision clase="k-rec" titulo="Comisionados recibidos" descripcion="Llegan de otras coordinaciones." boton="Ver origen" encabezado="Coordinación de origen" vacio="Sin comisionados recibidos con estos criterios." total={t.recibidos} reparto={t.origen} cero={!t.vigentes} retraso={retraso(1, 0.19)} />
            <KpiComision clase="k-env" titulo="Comisionados enviados" descripcion="Personal de CGOFP comisionado fuera. No suman a vigentes." boton="Ver destino" encabezado="Coordinación de destino" vacio="Sin comisionados enviados con estos criterios." total={t.enviados} reparto={t.destino} cero={!t.enviados} retraso={retraso(1, 0.26)} />
          </section>

          {t.vigentes === 0 ? (
            <section className="empty" aria-live="polite">
              <span className="eo" aria-hidden="true" />
              <span className="ew" aria-hidden="true">
                0
              </span>
              <span className="text-[12.5px] font-extrabold tracking-[.14em] uppercase text-[#B9BBF7]">Sin resultados</span>
              <h2 className="disp m-0 max-w-[640px] text-[clamp(34px,4vw,56px)] leading-[.95] font-extrabold tracking-[-.03em]">Nadie coincide con esta combinación.</h2>
              <p className="m-0 max-w-[560px] text-base leading-[1.55] text-white/80">{criterios}. Prueba quitar alguno de los criterios aplicados.</p>
              <button className="btn-w mt-2.5" type="button" onClick={limpiar}>
                Limpiar filtros
              </button>
            </section>
          ) : (
            <section className="bento" aria-label="Desgloses de personal">
              <article className="tile s7" style={retraso(1, 0.1)}>
                <div className="t-h">
                  <div>
                    <h2>Personal por Dirección</h2>
                    <p>Clic en una dirección para filtrar todo el tablero.</p>
                  </div>
                  <span className="t-tag num">{formatoEntero(t.total.direccion)} personas</span>
                </div>
                <div className="dirs">
                  {DIRECCIONES.map((d, i) => {
                    const n = cant('direccion', d.id);
                    const on = filtros.direccion === d.id;
                    const tip = `${formatoEntero(n)} personas · ${pct(n, t.total.direccion)} del total`;
                    return (
                      <button key={d.id} className={`rw dr ${clase('direccion', d.id, n)}`} type="button" aria-pressed={on} aria-label={`${d.nombre}: ${tip}. ${on ? 'Quitar filtro' : 'Filtrar por esta dirección'}`} onClick={() => alternar('direccion', d.id)} style={retraso(i, 0.06)}>
                        <span className="tip" aria-hidden="true">
                          <b>{tip}</b> · {on ? 'Quitar filtro' : 'Filtrar por esta dirección'}
                        </span>
                        <span className="dr-t">
                          <span className="dr-c disp" style={{ background: d.color }}>
                            {d.numero}
                          </span>
                          <span className="dr-n">
                            {d.corto}
                            <small>{d.nombre}</small>
                          </span>
                          <Cifra className="dr-v num" valor={n} />
                          <span className="dr-p">{pct(n, t.total.direccion)}</span>
                        </span>
                        <span className="trk">
                          <i style={{ width: `${Math.round((n / maxDir) * 100)}%`, background: d.color }} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </article>

              <article className="tile s5" style={retraso(1, 0.16)}>
                <div className="t-h">
                  <div>
                    <h2>Tipo de contrato</h2>
                    <p>Proporción de la plantilla vigente.</p>
                  </div>
                </div>
                <div className="ring">
                  <div className="ring-w">
                    <svg viewBox="0 0 140 140" role="img" aria-label="Anillo de tipos de contrato">
                      <circle cx="70" cy="70" r={RADIO} fill="none" stroke="#F1EFEA" strokeWidth="20" />
                      {anillo.map((s) => (
                        <circle
                          key={s.v}
                          className={`sg${filtros.contrato === s.v ? ' on' : filtros.contrato ? ' dim' : ''}`}
                          cx="70"
                          cy="70"
                          r={RADIO}
                          stroke={COLOR_CONTRATO[s.v]}
                          strokeDasharray={`${s.largo.toFixed(1)} ${CIRCUNFERENCIA.toFixed(1)}`}
                          strokeDashoffset={s.desfase.toFixed(1)}
                          onClick={() => alternar('contrato', s.v)}
                        />
                      ))}
                    </svg>
                    <div className="ring-c">
                      <Cifra className="num" valor={filtros.contrato ? cant('contrato', filtros.contrato) : t.total.contrato} />
                      <span>{filtros.contrato || 'personas'}</span>
                    </div>
                  </div>
                  <div className="lg">
                    {anillo.map((s) => (
                      <button key={s.v} className={`rw lg-r ${clase('contrato', s.v, s.n)}`} type="button" aria-pressed={filtros.contrato === s.v} onClick={() => alternar('contrato', s.v)}>
                        <span className="tip" aria-hidden="true">
                          <b>
                            {formatoEntero(s.n)} personas · {pct(s.n, t.total.contrato)}
                          </b>{' '}
                          · clic para filtrar
                        </span>
                        <i style={{ background: COLOR_CONTRATO[s.v] }} />
                        <span>{s.v}</span>
                        <Cifra className="num font-extrabold" valor={s.n} />
                        <em>{pct(s.n, t.total.contrato)}</em>
                      </button>
                    ))}
                  </div>
                </div>
              </article>

              <article className="tile s4" style={retraso(1, 0.22)}>
                <div className="t-h">
                  <div>
                    <h2>Personal por Sede</h2>
                    <p>Ranking de mayor a menor.</p>
                  </div>
                  <span className="t-tag">{sedes.length} sedes</span>
                </div>
                <div className="rank">
                  {sedes.map((s, i) => {
                    const n = cant('sede', s);
                    return (
                      <button key={s} className={`rw rk ${clase('sede', s, n)}`} type="button" aria-pressed={filtros.sede === s} onClick={() => alternar('sede', s)} style={retraso(i, 0.04)}>
                        <span className="tip" aria-hidden="true">
                          <b>
                            {formatoEntero(n)} personas · {pct(n, t.total.sede)}
                          </b>{' '}
                          · clic para filtrar
                        </span>
                        <span className="rn">{String(i + 1).padStart(2, '0')}</span>
                        <span className="rm">
                          <span>{s}</span>
                          <span className="mb">
                            <i style={{ width: `${Math.round((n / maxSede) * 100)}%` }} />
                          </span>
                        </span>
                        <span className="rv num">
                          <Cifra valor={n} />
                          <small>{pct(n, t.total.sede)}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </article>

              <article className="tile s3" style={retraso(1, 0.28)}>
                <div className="t-h">
                  <div>
                    <h2>Tipo de personal</h2>
                    <p>Origen del personal, como se captura en el alta.</p>
                  </div>
                </div>
                <div className="tower">
                  <div className="tw" role="img" aria-label="Proporción por tipo de personal">
                    {VALORES.tipo.map((v) => (
                      <i key={v} className={filtros.tipo && filtros.tipo !== v ? 'dim' : ''} style={{ flexGrow: porcentaje(cant('tipo', v), t.total.tipo), background: COLOR_TIPO[v] }} />
                    ))}
                  </div>
                  <div className="tps">
                    {VALORES.tipo.map((v) => {
                      const n = cant('tipo', v);
                      return (
                        <button key={v} className={`rw tp ${clase('tipo', v, n)}`} type="button" aria-pressed={filtros.tipo === v} onClick={() => alternar('tipo', v)}>
                          <span className="tip" aria-hidden="true">
                            <b>
                              {formatoEntero(n)} personas · {pct(n, t.total.tipo)}
                            </b>{' '}
                            · clic para filtrar
                          </span>
                          <span className="tpl">
                            <i style={{ background: COLOR_TIPO[v] }} />
                            {v}
                          </span>
                          <span className="tpv">
                            <Cifra className="num font-extrabold" valor={n} />
                            <em>{pct(n, t.total.tipo)}</em>
                          </span>
                          <span className="tpd">{DESCRIPCION_TIPO[v]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </article>

              <article className="tile s5" style={retraso(1, 0.34)}>
                <div className="t-h">
                  <div>
                    <h2>Personal por Denominación</h2>
                    <p>Las {dens.length} del catálogo, de mayor a menor. Clic para filtrar.</p>
                  </div>
                  <span className="t-tag">{dens.length} denominaciones</span>
                </div>
                <div className="dens">
                  {dens.map((v, i) => {
                    const n = cant('denominacion', v);
                    const color = COLOR_DENOMINACION_TABLERO[v as Denominacion];
                    return (
                      <button key={v} className={`rw dn ${clase('denominacion', v, n)}`} type="button" aria-pressed={filtros.denominacion === v} onClick={() => alternar('denominacion', v)} style={retraso(i, 0.035)}>
                        <span className="tip" aria-hidden="true">
                          <b>
                            {formatoEntero(n)} personas · {pct(n, t.total.denominacion)}
                          </b>{' '}
                          · clic para filtrar
                        </span>
                        <span className="rn">{i + 1}</span>
                        <span className="dm">
                          <span>{v}</span>
                          <span className="mb">
                            <i style={{ width: `${Math.round((n / maxDen) * 100)}%`, background: color }} />
                          </span>
                        </span>
                        <span className="rv num">
                          <Cifra valor={n} />
                          <small>{pct(n, t.total.denominacion)}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </article>
            </section>
          )}
        </>
      )}
    </div>
  );
}

interface PropsKpiComision {
  readonly clase: string;
  readonly titulo: string;
  readonly descripcion: string;
  readonly boton: string;
  readonly encabezado: string;
  readonly vacio: string;
  readonly total: number;
  readonly reparto: readonly Reparto[];
  readonly cero: boolean;
  readonly retraso: { animationDelay: string };
}

/** Tarjeta de comisionados con barra por coordinación y desglose al pasar el cursor o enfocar. */
function KpiComision({ clase, titulo, descripcion, boton, encabezado, vacio, total, reparto, cero, retraso }: PropsKpiComision) {
  const id = useId();
  return (
    <article className={`kpi ${clase}${cero ? ' zero' : ''}`} style={retraso}>
      <span className="k-l">{titulo}</span>
      <Cifra className="k-n num" valor={total} />
      <span className="k-d">{descripcion}</span>
      <div className="k-co" aria-hidden="true">
        {reparto.map((r) => (
          <i key={r.clave} style={{ width: `${porcentaje(r.cantidad, total)}%`, background: r.color }} />
        ))}
      </div>
      <button className="k-more" type="button" aria-describedby={id}>
        {boton}
        <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" />
      </button>
      <div className="k-pop" role="tooltip" id={id}>
        <span className="pt">{encabezado}</span>
        {reparto.map((r) => (
          <div key={r.clave} className="pr">
            <i style={{ background: r.color }} />
            <span>
              {r.clave} · {coordinacion(r.clave)?.nombre.replace('Coordinación General de ', '') ?? r.clave}
            </span>
            <b>{formatoEntero(r.cantidad)}</b>
            <em>{pct(r.cantidad, total)}</em>
          </div>
        ))}
        {!reparto.length && <span className="text-[13px] text-[#C9C4CC]">{vacio}</span>}
      </div>
    </article>
  );
}
