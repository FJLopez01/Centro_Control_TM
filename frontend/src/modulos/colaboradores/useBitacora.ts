import { useCallback, useEffect, useState } from 'react';
import { useServicios } from '../../servicios/ServiciosContexto';
import type { Movimiento } from './reglasMovimientos';

type Estado = { fase: 'cargando' } | { fase: 'error' } | { fase: 'listo'; lista: readonly Movimiento[] };

/** Bitácora de movimientos (más reciente primero) con carga, error y altas locales sin recargar. */
export function useBitacora() {
  const { colaboradores } = useServicios();
  const [estado, setEstado] = useState<Estado>({ fase: 'cargando' });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true;
    colaboradores
      .listarMovimientos()
      .then((lista) => vigente && setEstado({ fase: 'listo', lista }))
      .catch(() => vigente && setEstado({ fase: 'error' }));
    return () => {
      vigente = false;
    };
  }, [colaboradores, intento]);

  const reintentar = useCallback(() => {
    setEstado({ fase: 'cargando' });
    setIntento((n) => n + 1);
  }, []);

  const agregar = useCallback((m: Movimiento) => {
    setEstado((e) => (e.fase === 'listo' ? { fase: 'listo', lista: [m, ...e.lista] } : e));
  }, []);

  return { estado, reintentar, agregar };
}
