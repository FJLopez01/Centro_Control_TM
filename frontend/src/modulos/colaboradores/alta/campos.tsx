import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

/** Campo con etiqueta, obligatoriedad y mensaje de error asociado. */
export function Campo({
  id,
  etiqueta,
  obligatorio = false,
  error,
  ancho = false,
  pista,
  children,
}: {
  id?: string | undefined;
  etiqueta: ReactNode;
  obligatorio?: boolean;
  error?: string | undefined;
  ancho?: boolean;
  pista?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`fl${error ? ' err' : ''}${ancho ? ' w2' : ''}`}>
      {id ? (
        <label htmlFor={id}>
          {etiqueta}
          {obligatorio && <em aria-hidden="true">*</em>}
        </label>
      ) : (
        <span className="lb">
          {etiqueta}
          {obligatorio && <em aria-hidden="true">*</em>}
        </span>
      )}
      {children}
      {pista && <span className="hint">{pista}</span>}
      {error && (
        <span className="fe" id={id ? `${id}-err` : undefined} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/** Atributos ARIA comunes para un control con posible error. */
export function aria(id: string, error: string | undefined) {
  return { id, 'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-err` : undefined } as const;
}

export function Segmento<T extends string>({
  etiqueta,
  opciones,
  valor,
  alElegir,
}: {
  etiqueta: string;
  opciones: readonly { valor: T; etiqueta: string }[];
  valor: T | '';
  alElegir: (v: T) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button key={o.valor} className={valor === o.valor ? 'on' : ''} type="button" aria-pressed={valor === o.valor} onClick={() => alElegir(o.valor)}>
          {o.etiqueta}
        </button>
      ))}
    </div>
  );
}

export function Fichas<T extends string>({
  etiqueta,
  opciones,
  valor,
  alElegir,
}: {
  etiqueta: string;
  opciones: readonly T[];
  valor: T | '';
  alElegir: (v: T) => void;
}) {
  return (
    <div className="chips" role="group" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button key={o} className={`ch${valor === o ? ' on' : ''}`} type="button" aria-pressed={valor === o} onClick={() => alElegir(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

export function Selector({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="selw">
      <select className="in sel" {...props}>
        {children}
      </select>
      <ChevronDown className="sel-ic" size={16} strokeWidth={2.4} aria-hidden="true" />
    </span>
  );
}

export function Contador({ actual, maximo }: { actual: number; maximo: number }) {
  return (
    <span className={`cnt${actual === maximo ? ' full' : ''}`} aria-live="polite">
      {actual}/{maximo}
    </span>
  );
}
