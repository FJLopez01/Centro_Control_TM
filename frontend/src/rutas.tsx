import type { ReactElement } from 'react';
import { Navigate, type RouteObject } from 'react-router';
import { MenuBienvenida } from './acceso/MenuBienvenida';
import { PantallaAcceso } from './acceso/PantallaAcceso';
import { MODULOS } from './config/modulos';
import { MarcoModulo } from './marco/MarcoModulo';
import { NoEncontrado } from './marco/NoEncontrado';
import { SeccionPendiente } from './marco/SeccionPendiente';
import { Comisionados } from './modulos/colaboradores/Comisionados';
import { Dashboard } from './modulos/colaboradores/Dashboard';
import { Directorio } from './modulos/colaboradores/Directorio';
import { Movimientos } from './modulos/colaboradores/Movimientos';
import { Organigrama } from './modulos/colaboradores/Organigrama';
import { Avisos } from './modulos/incidencias/Avisos';
import { Bitacora } from './modulos/incidencias/Bitacora';
import { Expedientes } from './modulos/incidencias/Expedientes';
import { Calendario } from './modulos/vacaciones/Calendario';
import { CargaMasiva } from './modulos/vacaciones/CargaMasiva';
import { Configuracion } from './modulos/vacaciones/Configuracion';
import { Documentos } from './modulos/vacaciones/Documentos';
import { Solicitudes } from './modulos/vacaciones/Solicitudes';
import { Vacacionista } from './modulos/vacaciones/Vacacionista';
import { RutaProtegida } from './sesion/RutaProtegida';

/** Secciones ya implementadas (módulo/sección). Las demás muestran su estado pendiente. */
const PANTALLAS: Readonly<Record<string, ReactElement>> = {
  'colaboradores/dashboard': <Dashboard />,
  'colaboradores/directorio': <Directorio />,
  'colaboradores/comisionados': <Comisionados />,
  'colaboradores/movimientos': <Movimientos />,
  'colaboradores/organigrama': <Organigrama />,
  'vacaciones/calendario': <Calendario />,
  'vacaciones/vacacionista': <Vacacionista />,
  'vacaciones/solicitudes': <Solicitudes />,
  'vacaciones/carga-masiva': <CargaMasiva />,
  'vacaciones/documentos': <Documentos />,
  'vacaciones/configuracion': <Configuracion />,
  'incidencias/bitacora': <Bitacora />,
  'incidencias/expedientes': <Expedientes />,
  'incidencias/avisos': <Avisos />,
};

/**
 * Rutas de la aplicación. Cada módulo monta su marco y una ruta por sección;
 * al implementar una sección se sustituye su SeccionPendiente por la pantalla real.
 */
export const rutas: RouteObject[] = [
  { path: '/acceso', element: <PantallaAcceso /> },
  {
    element: <RutaProtegida />,
    children: [
      { index: true, element: <MenuBienvenida /> },
      ...MODULOS.map(
        (modulo): RouteObject => ({
          path: modulo.id,
          element: <MarcoModulo modulo={modulo} />,
          children: [
            { index: true, element: <Navigate to={modulo.secciones[0]?.ruta ?? '/'} replace /> },
            ...modulo.secciones.map((seccion) => ({
              path: seccion.ruta,
              element: PANTALLAS[`${modulo.id}/${seccion.ruta}`] ?? <SeccionPendiente modulo={modulo} seccion={seccion} />,
            })),
          ],
        }),
      ),
    ],
  },
  { path: '*', element: <NoEncontrado /> },
];
