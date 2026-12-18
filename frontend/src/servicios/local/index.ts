import type { Servicios } from '../contratos';
import { crearAccesoLocal } from './acceso';
import { crearColaboradoresLocal } from './colaboradores';
import { crearIncidenciasLocal } from './incidencias';
import { RESUMEN_LOCAL } from './semilla';
import { crearVacacionesLocal } from './vacaciones';

export function crearServiciosLocales(): Servicios {
  const acceso = crearAccesoLocal();
  const colaboradores = crearColaboradoresLocal(() => acceso.sesionActual()?.nombre ?? 'Sistema');
  const vacaciones = crearVacacionesLocal(colaboradores);
  return {
    acceso,
    colaboradores,
    vacaciones,
    incidencias: crearIncidenciasLocal(colaboradores, vacaciones),
    resumen: {
      async obtenerResumen() {
        return RESUMEN_LOCAL;
      },
    },
  };
}
