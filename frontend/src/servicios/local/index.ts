import type { Servicios } from '../contratos';
import { crearAccesoLocal } from './acceso';
import { crearColaboradoresLocal } from './colaboradores';
import { RESUMEN_LOCAL } from './semilla';

export function crearServiciosLocales(): Servicios {
  const acceso = crearAccesoLocal();
  return {
    acceso,
    colaboradores: crearColaboradoresLocal(() => acceso.sesionActual()?.nombre ?? 'Sistema'),
    resumen: {
      async obtenerResumen() {
        return RESUMEN_LOCAL;
      },
    },
  };
}
