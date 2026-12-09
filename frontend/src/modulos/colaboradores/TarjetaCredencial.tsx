import type { CSSProperties, MouseEvent } from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import { COLOR_DENOMINACION, PUESTOS, direccion } from './catalogos';
import { claseEstatus, etiquetaEstatus, iniciales, nombreCompleto, nombrePuesto } from './reglas';
import type { Colaborador } from './tipos';

interface Props {
  readonly colaborador: Colaborador;
  readonly indice: number;
  readonly nuevo: boolean;
  readonly reducido: boolean;
  readonly alAbrir: (c: Colaborador) => void;
}

/** Credencial del directorio: se inclina siguiendo al cursor y abre el expediente. */
export function TarjetaCredencial({ colaborador: c, indice, nuevo, reducido, alAbrir }: Props) {
  const [fondo, texto] = COLOR_DENOMINACION[c.denominacion];
  const dir = direccion(c.direccion);
  const puesto = c.puesto ? PUESTOS[c.puesto] : undefined;
  const plaza = c.plaza || (puesto?.tipo === 'u' ? 'Plaza única' : '');
  const nombre = nombreCompleto(c);
  const estatus = etiquetaEstatus(c);

  function mover(e: MouseEvent<HTMLButtonElement>) {
    if (reducido) return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -7}deg`);
    el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 9}deg`);
    el.style.setProperty('--gx', `${((e.clientX - r.left) / r.width) * 100}%`);
  }
  function salir(e: MouseEvent<HTMLButtonElement>) {
    e.currentTarget.style.setProperty('--rx', '0deg');
    e.currentTarget.style.setProperty('--ry', '0deg');
  }

  return (
    <button
      className={`cr cr-${c.estatus}${nuevo ? ' new' : ''}`}
      type="button"
      style={{ animationDelay: `${(Math.min(indice, 16) * 0.035).toFixed(3)}s` } as CSSProperties}
      aria-label={`${nombre}, ${estatus}, ${nombrePuesto(c)}, sede ${c.sede}. Abrir expediente`}
      onClick={() => alAbrir(c)}
      onMouseMove={mover}
      onMouseLeave={salir}
    >
      <span className="cr-in">
        <span className="cr-slot" aria-hidden="true" />
        <span className="cr-top">
          <span className="cr-den" style={{ background: fondo, color: texto }}>
            {c.denominacion}
          </span>
          <span className="cr-dn disp" title={dir.nombre}>
            {dir.numero}
          </span>
        </span>
        <span className="cr-id">
          <span className="cr-ph">
            {c.foto ? <img src={c.foto} alt="" /> : <span className="disp">{iniciales(c)}</span>}
          </span>
          <span className="cr-num num">N.º {c.numero}</span>
          <span className="cr-name disp">{nombre}</span>
          <span className={`st ${claseEstatus(c)}`}>{estatus}</span>
        </span>
        <span className="cr-body">
          <span className="cr-k">Dirección</span>
          <span className="cr-v">{dir.corto}</span>
          <span className="cr-k">Puesto</span>
          <span className="cr-v cr-pu">{nombrePuesto(c)}</span>
          <span className="cr-tags">
            {plaza && <span className="pz">{plaza}</span>}
            {c.reportaA && <span className="pz soft">Reporta a Subgerente {c.reportaA}</span>}
          </span>
        </span>
        <span className="cr-foot">
          <span className="cr-sede">
            <MapPin size={14} strokeWidth={2} aria-hidden="true" />
            {c.sede}
          </span>
          <span className="cr-go" aria-hidden="true">
            <ArrowRight size={16} strokeWidth={2.4} />
          </span>
        </span>
      </span>
    </button>
  );
}
