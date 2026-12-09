import type { Servicios } from '../contratos';
import { crearAccesoLocal } from './acceso';
import { crearColaboradoresLocal } from './colaboradores';
import { RESUMEN_LOCAL } from './semilla';

export function crearServiciosLocales(): Servicios {
  return {
    acceso: crearAccesoLocal(),
    colaboradores: crearColaboradoresLocal(),
    resumen: {
      async obtenerResumen() {
        return RESUMEN_LOCAL;
      },
    },
  };
}
