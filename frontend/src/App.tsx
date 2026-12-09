import { RouterProvider, createBrowserRouter } from 'react-router';
import { rutas } from './rutas';
import { ProveedorServicios } from './servicios/ServiciosContexto';
import { ProveedorSesion } from './sesion/SesionContexto';

const enrutador = createBrowserRouter(rutas);

export function App() {
  return (
    <ProveedorServicios>
      <ProveedorSesion>
        <RouterProvider router={enrutador} />
      </ProveedorSesion>
    </ProveedorServicios>
  );
}
