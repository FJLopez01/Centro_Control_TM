import type { Servicios } from '../contratos';
import { crearAccesoLocal } from './acceso';
import { crearColaboradoresLocal } from './colaboradores';
import { RESUMEN_LOCAL } from './semilla';
import { crearVacacionesLocal } from './vacaciones';

export function crearServiciosLocales(): Servicios {
  const acceso = crearAccesoLocal();
  const colaboradores = crearColaboradoresLocal(() => acceso.sesionActual()?.nombre ?? 'Sistema');
  return {
    acceso,
    colaboradores,
    vacaciones: crearVacacionesLocal(colaboradores),
    resumen: {
      async obtenerResumen() {
        return RESUMEN_LOCAL;
      },
    },
  };
}
