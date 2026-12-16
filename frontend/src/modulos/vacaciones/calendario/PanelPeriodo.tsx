import { useRef } from 'react';
import { Link } from 'react-router';
import { X } from 'lucide-react';
import { Capa } from '../../../componentes/Capa';
import { useDialogo } from '../../../componentes/useDialogo';
import { DIRECCIONES } from '../../colaboradores/catalogos';
import { iniciales, nombreCompleto } from '../../colaboradores/reglas';
import type { Evento } from '../reglasCalendario';
import { etiquetaSemestre, fechaCorta, inhabilesEn, rango, saldo, type MapaInhabiles, type PeriodoCalculado } from '../reglas';
import { colorDe, nombreCorto } from './VistasCalendario';

interface Props {
  readonly evento: Evento;
  /** Todos los eventos programados (para las coincidencias en la misma Dirección). */
  readonly eventos: readonly Evento[];
  readonly periodos: readonly PeriodoCalculado[];
  readonly inhabiles: MapaInhabiles;
  readonly hoy: string;
  readonly alCerrar: () => void;
}

function estado(e: Evento): readonly [texto: string, clase: string] {
  if (e.solicitud) return e.solicitud.estado === 'apr' ? ['Cambio aprobado · pendiente de firma', 'apr'] : ['Cambio pendiente del Director', 'pend'];
  if (e.periodo?.licencia) return ['Reprogramación por licencia médica', 'rec'];
  return e.estado === 'fir' ? ['Modificado · cambio firmado', 'fir'] : ['Programado', 'apr'];
}

/** Detalle de un periodo (o de las nuevas fechas de un cambio en proceso) con su saldo y coincidencias. */
export function PanelPeriodo({ evento: e, eventos, periodos, inhabiles, hoy, alCerrar }: Props) {
  const panel = useRef<HTMLElement>(null);
  useDialogo(panel, alCerrar);

  const p = e.persona;
  const dir = DIRECCIONES.find((d) => d.id === p.direccion);
  const { col } = colorDe(p);
  const [texto, clase] = estado(e);
  const s = saldo(p.fechaIngreso, e.semestre, periodos.filter((x) => x.colaborador === p.id), hoy);
  const festivos = inhabilesEn(e.inicio, e.fin, inhabiles);
  const naturales = e.b - e.a + 1;
  const original = e.solicitud ? periodos.find((x) => x.id === e.solicitud?.periodo) : undefined;
  const ranura = e.solicitud ? `Cambio del ${original?.ranura.toLowerCase() ?? 'periodo'}` : e.periodo?.ranura;
  const licencia = e.periodo?.licencia;
  const coinciden = eventos.filter((x) => x.estado !== 'pend' && x.persona.id !== p.id && x.persona.direccion === p.direccion && x.a <= e.b && x.b >= e.a);

  return (
    <Capa>
      <div className="vac">
        <div className="ov" onClick={alCerrar} aria-hidden="true" />
        <aside className="dw" role="dialog" aria-modal="true" aria-label="Detalle de vacaciones" ref={panel}>
          <div className="dw-band" style={{ background: col }}>
            <span className="dw-dir">{dir?.numero} · {dir?.corto}</span>
            <button className="x-btn lt" type="button" aria-label="Cerrar detalle" onClick={alCerrar}>
              <X size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
          <div className="dw-who">
            <span className="dw-av" style={{ background: col }}>{iniciales(p)}</span>
            <div>
              <b className="disp">{nombreCompleto(p)}</b>
              <small>
                <span className="num">N.º {p.numero}</span> · {p.denominacion} · {p.sede}
              </small>
            </div>
          </div>
          <div className="dw-b">
            <div className="dw-rng">
              <span className={`ve ${clase}`}>{texto}</span>
              <b className="disp">{rango(e.inicio, e.fin, true)}</b>
              <div className="dw-n">
                <span><b className="disp num">{e.dias}</b>días efectivos</span>
                <span><b className="disp num">{naturales}</b>días en calendario</span>
              </div>
            </div>
            <dl className="dw-dl">
              <div><dt>Periodo</dt><dd>{ranura} · {etiquetaSemestre(e.semestre)}</dd></div>
              <div><dt>Dirección</dt><dd>{dir?.nombre}</dd></div>
              <div><dt>Denominación</dt><dd>{p.denominacion}</dd></div>
              <div>
                <dt>Saldo</dt>
                <dd>{s.derecho ? `${s.disponibles} de ${s.derecho} días en el ${etiquetaSemestre(e.semestre)}${s.cerrado ? ' · cerrado' : ''}` : 'Sin derecho en este semestre'}</dd>
              </div>
            </dl>
            {licencia && (
              <div className="alc crit">
                <i aria-hidden="true">!</i>
                <div>
                  <b>Reprogramación por licencia médica</b>
                  <span>
                    Licencia {licencia.folio} del {rango(licencia.inicio, licencia.fin)}. El periodo no descuenta saldo y debe elegir nuevas fechas mediante una solicitud de cambio.
                  </span>
                </div>
              </div>
            )}
            {festivos.length > 0 && (
              <div className="dw-hol">
                <span className="lb">Se extiende por estos días · no se descuentan</span>
                {festivos.map((h) => (
                  <span key={h.fecha} className="mo-hol lft" style={{ position: 'static' }}>
                    {fechaCorta(h.fecha)} · {h.nombre}
                  </span>
                ))}
              </div>
            )}
            {coinciden.length > 0 && (
              <div className="dw-co">
                <span className="lb">
                  {coinciden.length} {coinciden.length === 1 ? 'coincidencia' : 'coincidencias'} en {dir?.corto}
                </span>
                {coinciden.slice(0, 6).map((x) => (
                  <div key={x.id} className="dw-ci">
                    <span className="og-av" style={{ background: col }}>{iniciales(x.persona)}</span>
                    <span>
                      <b>{nombreCorto(x.persona)}</b>
                      <small>{x.persona.sede} · {rango(x.inicio, x.fin)}</small>
                    </span>
                    <em>{x.persona.sede === p.sede ? 'Misma sede' : ''}</em>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="dw-f">
            {e.solicitud && (
              <Link className="pill-btn lg go" to={`/vacaciones/solicitudes?folio=${e.solicitud.folio}`}>
                Revisar solicitud
              </Link>
            )}
            <Link className="pill-btn ghost lg" to={`/vacaciones/vacacionista?colaborador=${p.id}`}>
              Ver saldo del colaborador
            </Link>
          </div>
        </aside>
      </div>
    </Capa>
  );
}
