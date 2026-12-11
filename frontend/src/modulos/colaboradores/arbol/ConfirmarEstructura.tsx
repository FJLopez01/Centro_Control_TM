import { useRef } from 'react';
import { Check, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Capa } from '../../../componentes/Capa';
import { useDialogo } from '../../../componentes/useDialogo';
import type { Cambio } from '../reglasEstructura';

export type Confirmacion = 'guardar' | 'descartar' | 'salir';

interface Props {
  readonly tipo: Confirmacion;
  readonly cambios: readonly Cambio[];
  readonly confirmado: boolean;
  readonly mostrarFaltaConfirmar: boolean;
  readonly guardando: boolean;
  readonly error: string;
  readonly alConfirmar: () => void;
  readonly alCancelar: () => void;
  readonly alGuardar: () => void;
  readonly alDescartar: () => void;
  readonly alRevisar: () => void;
}

/** Confirmación de guardar, descartar o salir del modo edición con la lista de cambios. */
export function ConfirmarEstructura(p: Props) {
  const dialogo = useRef<HTMLDivElement>(null);
  useDialogo(dialogo, () => !p.guardando && p.alCancelar());
  const n = p.cambios.length;
  const plural = n === 1 ? 'cambio' : 'cambios';
  const titulo = p.tipo === 'guardar' ? 'Confirmar cambios en la estructura orgánica' : p.tipo === 'descartar' ? `¿Descartar ${n} ${plural}?` : `Tienes ${n} ${plural} sin guardar`;
  const texto =
    p.tipo === 'guardar'
      ? 'Al guardar, el organigrama vigente, el selector de puestos del alta y los expedientes se actualizan con esta estructura.'
      : p.tipo === 'descartar'
        ? 'El borrador vuelve a la estructura vigente. Esta acción no se puede deshacer.'
        : 'Si sales del modo edición sin guardar, el borrador se descarta.';

  return (
    <Capa>
      <div className="ov dark" aria-hidden="true" />
      <div className="md-wrap">
        <div ref={dialogo} className={`og-cf ${p.tipo === 'guardar' ? 'save' : p.tipo === 'descartar' ? 'discard' : 'exit'}${p.guardando ? ' saving' : ''}`} role="alertdialog" aria-modal="true" aria-labelledby="og-cf-t">
          <span className="og-cf-ic" aria-hidden="true">
            {p.tipo === 'guardar' ? <ShieldCheck size={24} strokeWidth={2.2} /> : <TriangleAlert size={24} strokeWidth={2.2} />}
          </span>
          <h2 id="og-cf-t" className="disp">
            {titulo}
          </h2>
          <p className="og-p-txt">{texto}</p>
          <ul className="og-cf-l">
            {p.cambios.map((c, i) => (
              <li key={`${c.id}-${c.clase}`} className={c.clase} style={{ animationDelay: `${(Math.min(i, 12) * 0.04).toFixed(2)}s` }}>
                <span className="og-cf-t">{c.etiqueta}</span>
                <div>
                  <b>{c.texto}</b>
                  <small>{c.impacto}</small>
                </div>
              </li>
            ))}
          </ul>
          {p.tipo === 'guardar' && (
            <>
              <button
                className={`og-ck${p.confirmado ? ' on' : ''}${p.mostrarFaltaConfirmar && !p.confirmado ? ' err' : ''}`}
                type="button"
                role="checkbox"
                aria-checked={p.confirmado}
                onClick={p.alConfirmar}
                disabled={p.guardando}
              >
                <i aria-hidden="true">
                  <Check size={14} strokeWidth={3} />
                </i>
                <span>Revisé el impacto y confirmo que estos cambios modifican la estructura orgánica vigente.</span>
              </button>
              {p.mostrarFaltaConfirmar && !p.confirmado && (
                <span className="og-err" role="alert">
                  Marca la confirmación para guardar.
                </span>
              )}
              {p.error && (
                <span className="og-err" role="alert">
                  {p.error}
                </span>
              )}
              <div className="og-cf-a">
                <button className="pill-btn ghost lg" type="button" onClick={p.alCancelar} disabled={p.guardando}>
                  Seguir editando
                </button>
                <button className="pill-btn lg og-save" type="button" onClick={p.alGuardar} aria-busy={p.guardando}>
                  {p.guardando && <span className="og-spin" aria-hidden="true" />}
                  {p.guardando ? 'Guardando…' : `Guardar ${n} ${plural}`}
                </button>
              </div>
            </>
          )}
          {p.tipo === 'descartar' && (
            <div className="og-cf-a">
              <button className="pill-btn ghost lg" type="button" onClick={p.alCancelar}>
                Seguir editando
              </button>
              <button className="pill-btn red lg" type="button" onClick={p.alDescartar}>
                Descartar cambios
              </button>
            </div>
          )}
          {p.tipo === 'salir' && (
            <div className="og-cf-a">
              <button className="pill-btn ghost lg" type="button" onClick={p.alCancelar}>
                Seguir editando
              </button>
              <button className="pill-btn red lg" type="button" onClick={p.alDescartar}>
                Descartar y salir
              </button>
              <button className="pill-btn lg" type="button" onClick={p.alRevisar}>
                Revisar y guardar
              </button>
            </div>
          )}
        </div>
      </div>
    </Capa>
  );
}
