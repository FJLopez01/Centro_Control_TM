import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { validarCredenciales } from '../acceso/PantallaAcceso';
import { crearAccesoLocal, MAX_INTENTOS } from '../servicios/local/acceso';
import { montarEn } from './montar';

async function entrar(usuario = 'elena.ruiz@cgofp.gob.mx', contrasena = 'Control2026') {
  const u = userEvent.setup();
  await u.type(screen.getByLabelText('Usuario o correo institucional'), usuario);
  await u.type(screen.getByLabelText('Contraseña'), contrasena);
  await u.click(screen.getByRole('button', { name: 'Entrar al sistema' }));
  return u;
}

describe('Acceso', () => {
  it('valida campos vacíos y correos mal formados', () => {
    expect(validarCredenciales('', '')).toMatchObject({
      usuario: 'Escribe tu usuario o correo institucional.',
      contrasena: 'Escribe tu contraseña.',
    });
    expect(validarCredenciales('nombre@dominio', 'x').usuario).toBe('Ese correo no tiene un formato válido.');
    expect(validarCredenciales('elena.ruiz', 'x').usuario).toBe('');
  });

  it('redirige a acceso cuando no hay sesión', async () => {
    const { enrutador } = montarEn('/vacaciones/calendario');
    await screen.findByRole('heading', { name: /Centro de\s*Control/ });
    expect(enrutador.state.location.pathname).toBe('/acceso');
  });

  it('muestra los intentos restantes con credenciales incorrectas', async () => {
    montarEn('/acceso');
    await entrar('elena.ruiz', 'incorrecta');
    expect(await screen.findByRole('alert')).toHaveTextContent(`Te quedan ${MAX_INTENTOS - 1} intentos`);
  });

  it('bloquea temporalmente después del máximo de intentos', async () => {
    const acceso = crearAccesoLocal();
    let ultimo;
    for (let i = 0; i < MAX_INTENTOS; i++) {
      ultimo = await acceso.iniciarSesion({ usuario: 'elena.ruiz', contrasena: 'x', recordar: false });
    }
    expect(ultimo).toMatchObject({ ok: false, motivo: 'bloqueado' });
    const correcto = await acceso.iniciarSesion({ usuario: 'elena.ruiz', contrasena: 'Control2026', recordar: false });
    expect(correcto).toMatchObject({ ok: false, motivo: 'bloqueado' });
  });
});

describe('Navegación principal', () => {
  it('entra al menú de bienvenida, abre un módulo y cambia de sección', async () => {
    const { enrutador } = montarEn('/acceso');
    const u = await entrar();

    await screen.findByRole('heading', { name: 'Elena,' });
    expect(await screen.findByText('Plantilla vigente')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: /^Vacaciones:/ }));
    await waitFor(() => expect(enrutador.state.location.pathname).toBe('/vacaciones/calendario'));
    expect(screen.getByRole('heading', { level: 1, name: 'Calendario' })).toBeInTheDocument();

    const secciones = screen.getByRole('navigation', { name: 'Secciones de Vacaciones' });
    expect(within(secciones).getAllByRole('link')).toHaveLength(6);
    await u.click(within(secciones).getByRole('link', { name: 'Carga masiva' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Carga masiva' })).toBeInTheDocument();
    expect(within(secciones).getByRole('link', { name: 'Carga masiva' })).toHaveAttribute('aria-current', 'page');
  });

  it('cambia de módulo desde el menú y vuelve al menú de bienvenida', async () => {
    sessionStorage.setItem(
      'cgofp.sesion',
      JSON.stringify({ id: 'u-0001', nombre: 'Elena Ruiz', nombreCorto: 'Elena', iniciales: 'ER', area: 'Coordinación Operativa' }),
    );
    const { enrutador } = montarEn('/colaboradores');
    const u = userEvent.setup();
    await waitFor(() => expect(enrutador.state.location.pathname).toBe('/colaboradores/dashboard'));

    await u.click(screen.getByRole('button', { name: 'Cambiar módulo' }));
    const menu = screen.getByRole('menu', { name: 'Módulos' });
    expect(within(menu).getByRole('menuitem', { name: /Colaboradores/ })).toHaveAttribute('aria-current', 'page');
    await u.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Cambiar módulo' }));
    await u.click(screen.getByRole('menuitem', { name: /Incidencias/ }));
    expect(enrutador.state.location.pathname).toBe('/incidencias/bitacora');

    await u.click(screen.getByRole('link', { name: 'Menú de bienvenida' }));
    expect(await screen.findByRole('heading', { name: 'Elena,' })).toBeInTheDocument();
  });

  it('muestra la página 404 en rutas desconocidas', async () => {
    montarEn('/no-existe');
    expect(await screen.findByRole('heading', { name: 'Esta página no existe.' })).toBeInTheDocument();
  });
});
