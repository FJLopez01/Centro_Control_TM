import { Plus, X } from 'lucide-react';
import { nombreTitular, type Estructura } from '../catalogos';
import { HIJO, NOMBRE_TIPO, etiquetaPlaza, impactoEdicion, nombreDe, type Borrador } from '../reglasEstructura';
import { plazasDe, rutaDe } from '../reglasOrganigrama';
import type { Colaborador } from '../tipos';

export interface AccionesEditor {
  readonly elegir: (id: string | null) => void;
  readonly renombrar: (id: string, v: string) => void;
  readonly cambiarCorto: (id: string, v: string) => void;
  readonly cambiarTipo: (id: string, tipo: 'u' | 'm') => void;
  readonly cambiarPlazas: (id: string, delta: number) => void;
  readonly restablecer: (id: string) => void;
  readonly quitar: (id: string) => void;
  readonly agregar: (padre?: string) => void;
}

interface Props {
  readonly borrador: Borrador;
  readonly vigente: Estructura;
  readonly ocupantes: ReadonlyMap<string, readonly Colaborador[]>;
  readonly id: string;
  /** Error de nombre del nodo (visible tras «Revisar y guardar» o al editarlo). */
  readonly error: string;
  /** Error al cambiar el tipo o el número de plazas. */
  readonly errorPlazas: string;
  readonly reducido: boolean;
  readonly acciones: AccionesEditor;
}

/** Editor del nodo elegido en el borrador, con vista previa del cambio y su impacto. */
export function EditorNodo({ borrador, vigente, ocupantes, id, error, errorPlazas, reducido, acciones: a }: Props) {
  const n = borrador[id]!;
  const original = vigente[id];
  const ruta = rutaDe(borrador, id);
  const antes = original ? nombreDe(original) : '';
  const despues = nombreDe(n);
  const cambio = !!original && (antes !== despues || original.corto !== n.corto);
  const pl = plazasDe(n, ocupantes);
  const mayor = pl.codigos.reduce((m, k, i) => (pl.por[k] ? i + 1 : m), 0);
  const hijo = HIJO[n.tipo];
  const restaurable = !!original && (cambio || original.plaza !== n.plaza || original.plazas !== n.plazas);
  const multi = n.plaza === 'm' || n.plaza === 'q';
  const etiquetaNombre = n.tipo === 'pu' || n.tipo === 'raiz' ? 'Nombre del puesto' : `Nombre de la ${NOMBRE_TIPO[n.tipo].toLowerCase()}`;

  return (
    <div className="og-pin og-ed" style={reducido ? undefined : { animation: 'cPop .4s cubic-bezier(.16,1,.3,1) both' }} key={id}>
      <div className="og-p-h">
        <span className="og-p-ey am">Editar · {n.tipo === 'raiz' ? 'Titular de la Coordinación' : NOMBRE_TIPO[n.tipo]}</span>
        <button className="x-btn og-x" type="button" aria-label="Cerrar editor" onClick={() => a.elegir(null)}>
          <X size={16} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
      {!original && (
        <span className="og-tag new" style={{ alignSelf: 'flex-start' }}>
          Nuevo en el borrador
        </span>
      )}
      {ruta.length > 0 && (
        <ol className="og-crumb" aria-label="Ruta jerárquica">
          {ruta.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => a.elegir(p.id)}>
                {p.tipo === 'raiz' ? 'Coordinación' : p.tipo === 'dir' ? p.corto || p.nombre : p.nombre}
              </button>
            </li>
          ))}
        </ol>
      )}
      <label className="og-fld">
        <span>{etiquetaNombre}</span>
        <input className={`in${error ? ' err' : ''}`} type="text" value={despues} onChange={(e) => a.renombrar(id, e.target.value)} aria-invalid={!!error} />
      </label>
      {error && (
        <span className="og-err" role="alert">
          {error}
        </span>
      )}
      {n.tipo === 'dir' && (
        <label className="og-fld">
          <span>Nombre corto</span>
          <input className="in" type="text" value={n.corto} onChange={(e) => a.cambiarCorto(id, e.target.value)} placeholder="Ej. Recursos Técnicos" />
        </label>
      )}
      {cambio && (
        <div className="og-diff">
          <span className="og-p-ey">Vista previa del cambio</span>
          <s>{antes}</s>
          <b>{despues}</b>
        </div>
      )}
      {n.tipo !== 'pu' && n.tipo !== 'raiz' && (
        <p className="og-p-txt">
          Su titular se mostrará como <b>{nombreTitular(n)}</b>.
        </p>
      )}
      <div className="og-imp">
        <h4>Impacto en el árbol</h4>
        <ul>
          {impactoEdicion(borrador, id, ocupantes).map((i) => (
            <li key={i.l}>
              <b className="num">{i.n}</b>
              <span>{i.l}</span>
            </li>
          ))}
        </ul>
      </div>
      {n.tipo === 'pu' ? (
        <div className="og-fld">
          <span>Tipo de plaza</span>
          <div className="seg" role="group" aria-label="Tipo de plaza">
            {(['u', 'm'] as const).map((t) => {
              const on = (t === 'u') === (n.plaza === 'u');
              return (
                <button key={t} className={on ? 'on' : ''} type="button" aria-pressed={on} onClick={() => a.cambiarTipo(id, t)}>
                  {t === 'u' ? 'Titular único' : 'Multiplaza'}
                </button>
              );
            })}
          </div>
          {multi && (
            <>
              <div className="og-step">
                <button type="button" aria-label="Quitar una plaza" onClick={() => a.cambiarPlazas(id, -1)}>
                  −
                </button>
                <b className="disp num" aria-live="polite">
                  {n.plazas}
                </b>
                <button type="button" aria-label="Agregar una plaza" onClick={() => a.cambiarPlazas(id, 1)}>
                  +
                </button>
                <span>plazas autorizadas</span>
              </div>
              <span className="hint">
                Plazas A1 … A{n.plazas} · {pl.ocupadas} ocupadas{mayor >= 2 ? ` · mínimo ${mayor} por la plaza A${mayor}` : ''}
              </span>
            </>
          )}
          {n.plaza === 'q' && <span className="hint">Las plazas de este puesto se reparten entre los Subgerentes A1 y A2.</span>}
          {errorPlazas && (
            <span className="og-err" role="alert">
              {errorPlazas}
            </span>
          )}
        </div>
      ) : (
        <div className="og-fld">
          <span>Tipo de plaza del titular</span>
          <p className="og-p-txt m-0">
            {etiquetaPlaza(n)}
            {n.plaza === 't' ? ' · los maquinistas se asignan a uno u otro' : ''}
          </p>
        </div>
      )}
      <div className="og-p-act">
        {hijo && (
          <button className="pill-btn" type="button" onClick={() => a.agregar(id)}>
            Agregar {NOMBRE_TIPO[hijo].toLowerCase()} aquí
          </button>
        )}
        {restaurable && (
          <button className="pill-btn ghost" type="button" onClick={() => a.restablecer(id)}>
            Restablecer
          </button>
        )}
        {!original && (
          <button className="pill-btn ghost og-rm" type="button" onClick={() => a.quitar(id)}>
            Quitar del borrador
          </button>
        )}
      </div>
      <p className="og-tip">Los cambios se ven en el árbol al instante, pero solo se aplican a la estructura vigente cuando confirmas «Revisar y guardar».</p>
    </div>
  );
}

/** Panel del modo edición cuando no hay nodo elegido. */
export function InicioEdicion({ sinCambios, alAgregar }: { readonly sinCambios: boolean; readonly alAgregar: () => void }) {
  return (
    <div className="og-pin og-ed">
      <span className="og-p-ey am">Administrar estructura</span>
      <h3 className="disp og-p-n">Edita sobre el árbol.</h3>
      <ol className="og-howto">
        <li>
          <b>Selecciona</b> una unidad o puesto para renombrarlo o cambiar su tipo de plaza.
        </li>
        <li>
          <b>Usa +</b> en cualquier unidad para agregar dentro de ella, o crea una jerarquía nueva.
        </li>
        <li>
          <b>Revisa el impacto</b> y confirma. Nada cambia hasta guardar.
        </li>
      </ol>
      <button className="pill-btn lg" type="button" onClick={alAgregar}>
        <Plus size={16} strokeWidth={2.6} aria-hidden="true" className="mr-1.5" />
        Agregar unidad o puesto
      </button>
      {sinCambios && <p className="og-tip">El borrador es una copia de la estructura vigente.</p>}
    </div>
  );
}
