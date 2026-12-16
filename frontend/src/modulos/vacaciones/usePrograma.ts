import { useCallback, useEffect, useState } from 'react';
import { useServicios } from '../../servicios/ServiciosContexto';
import type { Colaborador } from '../colaboradores/tipos';
import { calcularPeriodos, mapaInhabiles, plantillaVacaciones, type MapaInhabiles, type PeriodoCalculado } from './reglas';
import type { ProgramaVacaciones } from './tipos';

export interface DatosVacaciones {
  readonly plantilla: readonly Colaborador[];
  readonly personas: ReadonlyMap<string, Colaborador>;
  readonly programa: ProgramaVacaciones;
  readonly inhabiles: MapaInhabiles;
  readonly periodos: readonly PeriodoCalculado[];
}

type Estado = { fase: 'cargando' } | { fase: 'error' } | ({ fase: 'listo' } & DatosVacaciones);

/** Plantilla y programa de vacaciones, con los periodos ya calculados sobre el catálogo de días inhábiles. */
export function usePrograma() {
  const { colaboradores, vacaciones } = useServicios();
  const [estado, setEstado] = useState<Estado>({ fase: 'cargando' });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true;
    Promise.all([colaboradores.listar(), vacaciones.programa()])
      .then(([lista, programa]) => {
        if (!vigente) return;
        const plantilla = plantillaVacaciones(lista);
        const inhabiles = mapaInhabiles(programa.inhabiles);
        setEstado({
          fase: 'listo',
          plantilla,
          personas: new Map(lista.map((c) => [c.id, c])),
          programa,
          inhabiles,
          periodos: calcularPeriodos(programa.periodos, inhabiles, programa.licencias),
        });
      })
      .catch(() => vigente && setEstado({ fase: 'error' }));
    return () => {
      vigente = false;
    };
  }, [colaboradores, vacaciones, intento]);

  const reintentar = useCallback(() => {
    setEstado({ fase: 'cargando' });
    setIntento((n) => n + 1);
  }, []);

  return { estado, reintentar };
}
