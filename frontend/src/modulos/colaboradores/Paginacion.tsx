import { ChevronLeft, ChevronRight } from 'lucide-react';
import { POR_PAGINA, ventanaPaginas } from './reglas';

interface Props {
  readonly pagina: number;
  readonly total: number;
  readonly resultados: number;
  readonly alCambiar: (pagina: number) => void;
}

export function Paginacion({ pagina, total, resultados, alCambiar }: Props) {
  const desde = resultados ? (pagina - 1) * POR_PAGINA + 1 : 0;
  const hasta = Math.min(resultados, pagina * POR_PAGINA);
  return (
    <nav className="pg up" aria-label="Paginación del directorio">
      <span className="pg-rng" aria-live="polite">
        Mostrando{' '}
        <b className="num">
          {desde}–{hasta}
        </b>{' '}
        de <b className="num">{resultados}</b> colaboradores
      </span>
      {total > 1 && (
        <div className="pg-ctl">
          <button
            className="pg-ar"
            type="button"
            aria-label="Página anterior"
            aria-disabled={pagina <= 1}
            onClick={() => pagina > 1 && alCambiar(pagina - 1)}
          >
            <ChevronLeft size={14} strokeWidth={2.6} aria-hidden="true" />
            <span>Anterior</span>
          </button>
          {ventanaPaginas(pagina, total).map((n, i) =>
            n === 'salto' ? (
              <span key={`salto-${i}`} className="pg-gap" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={n}
                className={`pg-n${n === pagina ? ' on' : ''}`}
                type="button"
                aria-label={`Página ${n}`}
                aria-current={n === pagina ? 'page' : undefined}
                onClick={() => alCambiar(n)}
              >
                {n}
              </button>
            ),
          )}
          <button
            className="pg-ar"
            type="button"
            aria-label="Página siguiente"
            aria-disabled={pagina >= total}
            onClick={() => pagina < total && alCambiar(pagina + 1)}
          >
            <span>Siguiente</span>
            <ChevronRight size={14} strokeWidth={2.6} aria-hidden="true" />
          </button>
        </div>
      )}
    </nav>
  );
}
