import { ArrowRight, MapPin } from 'lucide-react';
import { fechaCorta } from '../../utilidades/formato';
import { PUESTOS, coordinacion, direccion } from './catalogos';
import { ETIQUETA_VIGENCIA, avance, contraparte, textoDias, vigencia, type ModoComision } from './comisiones';
import { iniciales, nombreCompleto } from './reglas';
import type { Colaborador } from './tipos';

interface Props {
  readonly colaborador: Colaborador;
  readonly recibido: boolean;
  readonly hoy: string;
  readonly indice: number;
  readonly nuevo: boolean;
  readonly alAbrir: (c: Colaborador) => void;
  readonly alGestionar: (c: Colaborador, modo: ModoComision) => void;
}

/** Renglón de comisionado: identidad, origen/destino, barra de vigencia, estatus y acciones. */
export function FilaComisionado({ colaborador: c, recibido, hoy, indice, nuevo, alAbrir, alGestionar }: Props) {
  const com = c.comision;
  const v = vigencia(com, hoy);
  const pct = avance(com, hoy);
  const co = coordinacion(contraparte(c));
  const nombre = nombreCompleto(c);
  const pu = c.puesto ? PUESTOS[c.puesto] : undefined;
  const enCurso = v.estado === 'vig' || v.estado === 'pv' || v.estado === 'venc';
  const aria = `Ver expediente de ${nombre}`;

  return (
    <article data-id={c.id} className={`cm-row ${v.estado}${nuevo ? ' new' : ''}`} style={{ animationDelay: `${Math.min(indice, 14) * 0.04}s` }}>
      <button className="cm-id" type="button" aria-label={aria} onClick={() => alAbrir(c)}>
        <span className="cm-ph">{c.foto ? <img src={c.foto} alt="" /> : <span className="disp">{iniciales(c)}</span>}</span>
        <span className="cm-nm">
          <b>{nombre}</b>
          <small className="num">N.º {c.numero}</small>
        </span>
      </button>

      {recibido ? (
        <>
          <div className="cm-c cm-co">
            <span className="cm-cos">{co?.clave ?? contraparte(c)}</span>
            <small>{co?.nombre}</small>
            <span className="cm-pu">
              <i>Puesto de origen</i>
              {c.puestoOrigen || '—'}
            </span>
          </div>
          <div className="cm-c cm-at">
            <b>{direccion(c.direccion).corto}</b>
            <span className="cr-sede">
              <MapPin size={13} strokeWidth={2} aria-hidden="true" />
              {c.sede}
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="cm-c cm-at">
            <b>{pu?.nombre ?? '—'}</b>
            <span>
              {direccion(c.direccion).corto} · <em className="pz">{pu ? (pu.tipo === 'u' ? 'Plaza única' : `Plaza ${c.plaza}`) : ''}</em>
            </span>
            <span className="cr-sede">
              <MapPin size={13} strokeWidth={2} aria-hidden="true" />
              {c.sede}
            </span>
          </div>
          <div className="cm-c cm-co">
            <span className="cm-cos">
              <ArrowRight size={12} strokeWidth={2.8} aria-hidden="true" />
              {co?.clave ?? contraparte(c)}
            </span>
            <small>{co?.nombre}</small>
          </div>
        </>
      )}

      <div className="cm-c cm-vig">
        <div className="cm-tl" role="img" aria-label={`${pct} por ciento de la vigencia transcurrida`}>
          <i style={{ width: `${pct}%` }} />
          <em style={{ left: `${pct}%` }} />
        </div>
        <span className="num">
          {com ? fechaCorta(com.inicio) : '—'} → {com ? fechaCorta(com.fin) : '—'}
        </span>
        <small>{textoDias(com, v)}</small>
      </div>

      <div className="cm-c cm-stc">
        <span className={`vg ${v.estado}`}>{ETIQUETA_VIGENCIA[v.estado]}</span>
        <small className="num">{com?.oficio || 'Sin oficio'}</small>
      </div>

      <div className="cm-act">
        {v.estado === 'sin' && c.estatus === 'com' && (
          <button className="pill-btn" type="button" onClick={() => alGestionar(c, 'vigencia')}>
            Registrar vigencia
          </button>
        )}
        {enCurso && (
          <>
            <button className="pill-btn ghost" type="button" onClick={() => alGestionar(c, 'prorrogar')}>
              Prorrogar
            </button>
            <button className="pill-btn ghost" type="button" onClick={() => alGestionar(c, 'concluir')}>
              Concluir
            </button>
          </>
        )}
        <button className="cm-go" type="button" aria-label={aria} onClick={() => alAbrir(c)}>
          <ArrowRight size={16} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
