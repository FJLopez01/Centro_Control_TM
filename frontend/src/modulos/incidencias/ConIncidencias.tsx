import type { ReactNode } from "react";
import { useIncidencias, type DatosModulo } from "./useIncidencias";
import "../colaboradores/colaboradores.css";
import "./incidencias.css";

/** Carga los datos del módulo y muestra los estados de carga y error de cada sección. */
export function ConIncidencias({
  que,
  children,
}: {
  que: string;
  children: (datos: DatosModulo, recargar: () => void) => ReactNode;
}) {
  const { estado, reintentar, recargar } = useIncidencias();
  if (estado.fase === "error")
    return (
      <section className="inc empty" role="alert">
        <span className="eo" aria-hidden="true" />
        <span className="e-k">Sin conexión</span>
        <h2 className="disp e-t">No se pudo cargar {que}.</h2>
        <p className="e-p">Vuelve a intentarlo en unos segundos.</p>
        <button className="btn-w" type="button" onClick={reintentar}>
          Reintentar
        </button>
      </section>
    );
  if (estado.fase === "cargando")
    return (
      <div className="inc" aria-busy="true" aria-label={`Cargando ${que}`}>
        <div className="sk-list">
          <div className="sk sk-h" />
          {[46, 38, 52, 42].map((w, i) => (
            <div
              key={w}
              className="sk sk-r"
              style={{ animationDelay: `${i * 0.1}s` }}
            >
              <div className="sk-in">
                <i style={{ width: `${w}%` }} />
                <i style={{ width: `${w + 20}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  return children(estado, recargar);
}
