import { useCallback, useEffect, useState } from 'react';
import { useServicios } from '../../servicios/ServiciosContexto';
import type { Colaborador } from './tipos';

type Estado =
  | { fase: 'cargando' }
  | { fase: 'error' }
  | { fase: 'listo'; lista: readonly Colaborador[] };

export function useColaboradores() {
  const { colaboradores } = useServicios();
  const [estado, setEstado] = useState<Estado>({ fase: 'cargando' });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true;
    colaboradores
      .listar()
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

  /** Agrega un alta confirmada por el servicio sin recargar la lista completa. */
  const agregar = useCallback((c: Colaborador) => {
    setEstado((e) => (e.fase === 'listo' ? { fase: 'listo', lista: [c, ...e.lista] } : e));
  }, []);

  /** Sustituye a un colaborador ya listado tras aplicar un movimiento. */
  const reemplazar = useCallback((c: Colaborador) => {
    setEstado((e) => (e.fase === 'listo' ? { fase: 'listo', lista: e.lista.map((x) => (x.id === c.id ? c : x)) } : e));
  }, []);

  /** Sustituye la plantilla completa (p. ej. tras guardar la estructura, que reubica plazas). */
  const sustituir = useCallback((lista: readonly Colaborador[]) => setEstado({ fase: 'listo', lista }), []);

  return { estado, reintentar, agregar, reemplazar, sustituir };
}
