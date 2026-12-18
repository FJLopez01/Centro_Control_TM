import { useCallback, useEffect, useState } from "react";
import { useServicios } from "../../servicios/ServiciosContexto";
import type { Colaborador } from "../colaboradores/tipos";
import {
  calcularPeriodos,
  mapaInhabiles,
  type MapaInhabiles,
  type PeriodoCalculado,
} from "../vacaciones/reglas";
import type { AvisoCruce, Incidencia } from "./tipos";

export interface DatosModulo {
  readonly incidencias: readonly Incidencia[];
  readonly avisos: readonly AvisoCruce[];
  readonly personas: ReadonlyMap<string, Colaborador>;
  readonly inhabiles: MapaInhabiles;
  /** Vacaciones programadas, para mostrarlas en el expediente. */
  readonly periodos: readonly PeriodoCalculado[];
}

type Estado =
  { fase: "cargando" } | { fase: "error" } | ({ fase: "listo" } & DatosModulo);

/** Bitácora, avisos de cruce y directorio para resolver nombres. */
export function useIncidencias() {
  const { colaboradores, incidencias, vacaciones } = useServicios();
  const [estado, setEstado] = useState<Estado>({ fase: "cargando" });
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    let vigente = true;
    Promise.all([
      colaboradores.listar(),
      incidencias.listar(),
      vacaciones.programa(),
    ])
      .then(([lista, d, programa]) => {
        if (!vigente) return;
        const inhabiles = mapaInhabiles(programa.inhabiles);
        setEstado({
          fase: "listo",
          ...d,
          personas: new Map(lista.map((c) => [c.id, c])),
          inhabiles,
          periodos: calcularPeriodos(
            programa.periodos,
            inhabiles,
            programa.licencias,
          ),
        });
      })
      .catch(() => vigente && setEstado({ fase: "error" }));
    return () => {
      vigente = false;
    };
  }, [colaboradores, incidencias, vacaciones, intento]);
  const reintentar = useCallback(() => {
    setEstado({ fase: "cargando" });
    setIntento((n) => n + 1);
  }, []);
  /** Vuelve a leer sin pasar por la pantalla de carga, p. ej. tras registrar una incidencia. */
  const recargar = useCallback(() => setIntento((n) => n + 1), []);
  return { estado, reintentar, recargar };
}
