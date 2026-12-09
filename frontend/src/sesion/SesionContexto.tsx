import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Usuario } from '../servicios/contratos';
import { useServicios } from '../servicios/ServiciosContexto';

interface ValorSesion {
  readonly usuario: Usuario | null;
  /** Abre la sesión en la interfaz después de que el servicio la validó. */
  establecer(usuario: Usuario): void;
  salir(): Promise<void>;
}

const Contexto = createContext<ValorSesion | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const { acceso } = useServicios();
  const [usuario, setUsuario] = useState<Usuario | null>(() => acceso.sesionActual());

  const establecer = useCallback((u: Usuario) => setUsuario(u), []);
  const salir = useCallback(async () => {
    await acceso.cerrarSesion();
    setUsuario(null);
  }, [acceso]);

  const valor = useMemo(() => ({ usuario, establecer, salir }), [usuario, establecer, salir]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): ValorSesion {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useSesion debe usarse dentro de ProveedorSesion');
  return valor;
}

/** Usuario garantizado: solo para pantallas detrás de RutaProtegida. */
export function useUsuario(): Usuario {
  const { usuario } = useSesion();
  if (!usuario) throw new Error('No hay sesión activa');
  return usuario;
}
