import { useEffect, useRef, useState } from 'react';

export function prefiereMenosMovimiento(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function useMenosMovimiento(): boolean {
  const [reducido, setReducido] = useState(prefiereMenosMovimiento);
  useEffect(() => {
    let consulta: MediaQueryList;
    try {
      consulta = window.matchMedia('(prefers-reduced-motion: reduce)');
    } catch {
      return;
    }
    const cambio = (e: MediaQueryListEvent) => setReducido(e.matches);
    consulta.addEventListener('change', cambio);
    return () => consulta.removeEventListener('change', cambio);
  }, []);
  return reducido;
}

/** Temporizadores que se limpian solos al desmontar. */
export function useTemporizadores() {
  const ids = useRef<number[]>([]);
  useEffect(() => () => ids.current.forEach((id) => window.clearTimeout(id)), []);
  return (ms: number, fn: () => void) => {
    ids.current.push(window.setTimeout(fn, ms));
  };
}
