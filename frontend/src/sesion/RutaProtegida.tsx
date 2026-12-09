import { Navigate, Outlet, useLocation } from 'react-router';
import { useSesion } from './SesionContexto';

export function RutaProtegida() {
  const { usuario } = useSesion();
  const ubicacion = useLocation();
  if (!usuario) return <Navigate to="/acceso" replace state={{ destino: ubicacion.pathname }} />;
  return <Outlet />;
}
