import type { Modulo, Seccion } from '../config/modulos';
import { useTituloDocumento } from '../componentes/TituloDocumento';

/**
 * Estado honesto de una sección cuyo bloque aún no se implementa:
 * no muestra datos ni controles que aparenten funcionar.
 */
export function SeccionPendiente({ modulo, seccion }: { modulo: Modulo; seccion: Seccion }) {
  useTituloDocumento(`${seccion.etiqueta} · ${modulo.nombre}`);
  return (
    <section className="sec-pend" aria-labelledby={`pend-${seccion.ruta}`}>
      <span className="sec-pend-k">{seccion.etiqueta} · en implementación</span>
      <h2 id={`pend-${seccion.ruta}`}>Se habilita en su bloque de trabajo.</h2>
      <p>
        Llegará con el diseño aprobado de la Línea C y sus reglas de negocio conectadas a la base de datos. Mientras
        tanto no se muestran datos ni controles que aparenten funcionar.
      </p>
      <ul aria-label="Alcance de la sección">
        {seccion.alcance.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </section>
  );
}
