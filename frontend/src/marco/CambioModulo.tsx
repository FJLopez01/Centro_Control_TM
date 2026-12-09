import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { LayoutGrid } from 'lucide-react';
import { MODULOS, rutaModulo, type Modulo } from '../config/modulos';

/** Menú «Cambiar módulo»: cierra con Escape, clic fuera o al elegir; flechas para recorrerlo. */
export function CambioModulo({ actual }: { actual: Modulo }) {
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('pointerdown', fuera);
    raiz.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    return () => document.removeEventListener('pointerdown', fuera);
  }, [abierto]);

  function teclas(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape' && abierto) {
      e.stopPropagation();
      setAbierto(false);
      boton.current?.focus();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = Array.from(raiz.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    if (!items.length) return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const siguiente = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[siguiente]?.focus({ preventScroll: true });
  }

  return (
    <div className="dd" ref={raiz} onKeyDown={teclas}>
      <button
        ref={boton}
        className="c-mod"
        type="button"
        aria-haspopup="menu"
        aria-label="Cambiar módulo"
        aria-expanded={abierto}
        onClick={() => setAbierto((v) => !v)}
      >
        <LayoutGrid size={16} strokeWidth={2.2} aria-hidden="true" />
        <span className="c-hide-sm">Cambiar módulo</span>
      </button>
      {abierto && (
        <div className="dd-m mod-m" role="menu" aria-label="Módulos">
          {MODULOS.map((m) => {
            const esActual = m.id === actual.id;
            return (
              <Link
                key={m.id}
                className="mod-o"
                role="menuitem"
                to={rutaModulo(m)}
                state={esActual ? undefined : { apertura: true }}
                aria-current={esActual ? 'page' : undefined}
                onClick={() => setAbierto(false)}
              >
                <i style={{ background: m.color }}>{m.numero}</i>
                <span>
                  <b>{m.nombre}</b>
                  <small>{esActual ? 'Estás aquí' : m.resumen}</small>
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
