import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { rutas } from '../rutas';
import { ProveedorServicios } from '../servicios/ServiciosContexto';
import { ProveedorSesion } from '../sesion/SesionContexto';

export function montarEn(ruta: string) {
  const enrutador = createMemoryRouter(rutas, { initialEntries: [ruta] });
  const vista = render(
    <ProveedorServicios>
      <ProveedorSesion>
        <RouterProvider router={enrutador} />
      </ProveedorSesion>
    </ProveedorServicios>,
  );
  return { ...vista, enrutador };
}
