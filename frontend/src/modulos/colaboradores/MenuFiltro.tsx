import { useCallback, useId, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { useCerrarFuera } from '../../componentes/useCerrarFuera';

export interface OpcionFiltro {
  readonly valor: string;
  readonly etiqueta: string;
  readonly cantidad: number;
}

interface Props {
  readonly etiqueta: string;
  readonly todas: string;
  readonly valor: string;
  readonly opciones: readonly OpcionFiltro[];
  readonly total: number;
  readonly alElegir: (valor: string) => void;
}

/** Desplegable de faceta con conteo por opción; se recorre con flechas. */
export function MenuFiltro({ etiqueta, todas, valor, opciones, total, alElegir }: Props) {
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const id = useId();
  const cerrar = useCallback(() => setAbierto(false), []);
  useCerrarFuera(abierto, raiz, cerrar);

  const lista: OpcionFiltro[] = [{ valor: '', etiqueta: todas, cantidad: total }, ...opciones];
  const actual = lista.find((o) => o.valor === valor) ?? lista[0];

  function elegir(v: string) {
    alElegir(v);
    setAbierto(false);
    boton.current?.focus();
  }

  function teclas(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = Array.from(raiz.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
    if (!items.length) return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const siguiente = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[siguiente]?.focus();
  }

  return (
    <div className={`dd${valor ? ' act' : ''}${abierto ? ' open' : ''}`} ref={raiz} onKeyDown={teclas}>
      <button
        ref={boton}
        className="dd-b"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        onClick={() => setAbierto((v) => !v)}
      >
        <small>{etiqueta}</small>
        <span>{actual?.etiqueta}</span>
        <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" />
      </button>
      {abierto && (
        <div className="dd-m filtro" role="listbox" id={id} aria-label={etiqueta}>
          {lista.map((o, i) => {
            const on = o.valor === valor;
            return (
              <button
                key={o.valor || 'todas'}
                className={`dd-o${on ? ' on' : ''}${o.valor && !o.cantidad ? ' zero' : ''}`}
                type="button"
                role="option"
                aria-selected={on}
                style={{ animationDelay: `${(i * 0.025).toFixed(3)}s` }}
                onClick={() => elegir(o.valor)}
                ref={on ? (el) => el?.focus({ preventScroll: true }) : undefined}
              >
                <span>{o.etiqueta}</span>
                <em>{o.cantidad}</em>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
