import { useEffect, useRef, type RefObject } from 'react';

const ENFOCABLES =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Comportamiento de diálogo modal: enfoca el primer control, mantiene el foco dentro (Tab),
 * Escape solicita cerrar, bloquea el desplazamiento del fondo y devuelve el foco al cerrar.
 */
export function useDialogo(contenedor: RefObject<HTMLElement | null>, alEscape: () => void) {
  const escape = useRef(alEscape);
  escape.current = alEscape;

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    const nodo = contenedor.current;
    const primero = nodo?.querySelector<HTMLElement>('[data-autofoco]') ?? nodo?.querySelector<HTMLElement>(ENFOCABLES);
    primero?.focus({ preventScroll: true });
    const desbordamiento = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const teclas = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        escape.current();
        return;
      }
      if (e.key !== 'Tab' || !nodo) return;
      const items = Array.from(nodo.querySelectorAll<HTMLElement>(ENFOCABLES)).filter((el) => el.offsetParent !== null || el === document.activeElement);
      const a = items[0];
      const z = items[items.length - 1];
      if (!a || !z) return;
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a.focus();
      }
    };
    document.addEventListener('keydown', teclas);
    return () => {
      document.removeEventListener('keydown', teclas);
      document.body.style.overflow = desbordamiento;
      previo?.focus?.({ preventScroll: true });
    };
  }, [contenedor]);
}
