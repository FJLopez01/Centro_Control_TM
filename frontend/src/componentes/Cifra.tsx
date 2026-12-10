import { useEffect, useRef, useState } from 'react';
import { formatoEntero } from '../utilidades/formato';
import { useMenosMovimiento } from '../utilidades/movimiento';

const DURACION = 700;

/** Número que transita desde su valor anterior al nuevo (sin animar si se prefiere menos movimiento). */
export function Cifra({ valor, className }: { readonly valor: number; readonly className?: string | undefined }) {
  const reducido = useMenosMovimiento();
  const [mostrado, setMostrado] = useState(reducido ? valor : 0);
  const actual = useRef(mostrado);

  useEffect(() => {
    if (reducido) {
      actual.current = valor;
      setMostrado(valor);
      return;
    }
    const desde = actual.current;
    if (desde === valor) return;
    let inicio = 0;
    let marco = requestAnimationFrame(function paso(t) {
      if (!inicio) inicio = t;
      const p = Math.min(1, (t - inicio) / DURACION);
      const v = Math.round(desde + (valor - desde) * (1 - Math.pow(1 - p, 3)));
      actual.current = v;
      setMostrado(v);
      if (p < 1) marco = requestAnimationFrame(paso);
    });
    return () => cancelAnimationFrame(marco);
  }, [valor, reducido]);

  return (
    <span className={className} aria-label={formatoEntero(valor)}>
      <span aria-hidden="true">{formatoEntero(mostrado)}</span>
    </span>
  );
}
