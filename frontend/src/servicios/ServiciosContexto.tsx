import { createContext, useContext, type ReactNode } from 'react';
import type { Servicios } from './contratos';
import { crearServiciosLocales } from './local';

/**
 * Punto único de inyección. Cuando exista el API se cambia esta línea
 * por crearServiciosApi() sin modificar ningún componente.
 */
const serviciosPredeterminados: Servicios = crearServiciosLocales();

const Contexto = createContext<Servicios>(serviciosPredeterminados);

export function ProveedorServicios({ servicios, children }: { servicios?: Servicios; children: ReactNode }) {
  return <Contexto.Provider value={servicios ?? serviciosPredeterminados}>{children}</Contexto.Provider>;
}

export function useServicios(): Servicios {
  return useContext(Contexto);
}
