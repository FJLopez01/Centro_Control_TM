import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { montarEn } from './montar';

beforeEach(() => {
  sessionStorage.setItem(
    'cgofp.sesion',
    JSON.stringify({ id: 'u-0001', nombre: 'Elena Ruiz', nombreCorto: 'Elena', iniciales: 'ER', area: 'Coordinación Operativa' }),
  );
});

const credenciales = () => within(screen.getByRole('region', { name: 'Directorio de colaboradores' })).getAllByRole('button');

describe('Directorio de colaboradores', () => {
  it('muestra 10 credenciales por página y vuelve a la página 1 al buscar', async () => {
    const { enrutador } = montarEn('/colaboradores/directorio');
    const u = userEvent.setup();
    await screen.findByRole('region', { name: 'Directorio de colaboradores' });
    expect(credenciales()).toHaveLength(10);
    expect(screen.getByText(/Mostrando/)).toHaveTextContent('Mostrando 1–10 de 36 colaboradores');

    await u.click(screen.getByRole('button', { name: 'Página 4' }));
    expect(screen.getByText(/Mostrando/)).toHaveTextContent('Mostrando 31–36 de 36 colaboradores');
    expect(credenciales()).toHaveLength(6);

    await u.type(screen.getByRole('searchbox', { name: 'Buscar colaborador' }), 'tecnico');
    expect(enrutador.state.location.search).toBe('?q=tecnico');
    expect(screen.getByText(/Mostrando/)).toHaveTextContent(/^Mostrando 1–/);
  });

  it('filtra por estatus y muestra el estado vacío con salida', async () => {
    montarEn('/colaboradores/directorio?estatus=baja&sede=Chetumal');
    const u = userEvent.setup();
    expect(await screen.findByRole('heading', { name: 'Ninguna credencial coincide.' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(credenciales()).toHaveLength(10);
  });

  it('abre el expediente y lo cierra con Escape', async () => {
    montarEn('/colaboradores/directorio');
    const u = userEvent.setup();
    await screen.findByRole('region', { name: 'Directorio de colaboradores' });
    await u.click(credenciales()[0]!);
    const exp = screen.getByRole('dialog', { name: /^Expediente de / });
    expect(within(exp).getByText('Documentación')).toBeInTheDocument();
    await u.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('valida el paso, pide confirmación al descartar y registra un alta de personal externo', async () => {
    const { enrutador } = montarEn('/colaboradores/directorio');
    const u = userEvent.setup();
    await screen.findByRole('region', { name: 'Directorio de colaboradores' });
    await u.click(screen.getByRole('button', { name: 'Nuevo colaborador' }));
    const modal = screen.getByRole('dialog', { name: /Nuevo\s*Colaborador/ });

    await u.click(within(modal).getByRole('button', { name: /Siguiente/ }));
    expect(within(modal).getByText('Revisa 9 campos marcados en rojo.')).toBeInTheDocument();

    await u.type(within(modal).getByLabelText(/Número de empleado/), '55555');
    await u.keyboard('{Escape}');
    expect(within(modal).getByRole('alertdialog', { name: 'Confirmar descarte' })).toBeInTheDocument();
    await u.click(within(modal).getByRole('button', { name: 'Seguir editando' }));

    await u.click(within(modal).getByRole('button', { name: 'Femenino' }));
    await u.type(within(modal).getByLabelText(/Nombre\(s\)/), 'Lucía');
    await u.type(within(modal).getByLabelText(/Apellido paterno/), 'Itzá');
    const nacimiento = within(modal).getByLabelText(/Fecha de nacimiento/);
    await u.type(nacimiento, '1990-04-12');
    await u.type(within(modal).getByLabelText(/Teléfono/), '9991234567');
    await u.type(within(modal).getByLabelText(/^CURP/), 'iixl900412mynbbb09');
    expect(within(modal).getByText('18/18')).toBeInTheDocument();
    await u.type(within(modal).getByLabelText(/^RFC/), 'IIXL900412AB1');
    await u.type(within(modal).getByLabelText(/Correo/), 'lucia.itza@ejemplo.mx');
    await u.click(within(modal).getByRole('button', { name: /Siguiente/ }));

    expect(within(modal).getByText('Paso 2 de 4')).toBeInTheDocument();
    await u.type(within(modal).getByLabelText(/Fecha de ingreso/), '2024-03-01');
    await u.click(within(modal).getByRole('button', { name: 'Militar' }));
    await u.click(within(modal).getByRole('button', { name: 'Eventual' }));
    await u.selectOptions(within(modal).getByLabelText(/Nivel salarial/), 'P22');
    await u.selectOptions(within(modal).getByLabelText(/Grado \(Guardia Nacional\)/), 'Teniente');
    await u.type(within(modal).getByLabelText(/Escalón/), '3/O. ELN. 2024');
    await u.type(within(modal).getByLabelText(/Matrícula militar/), 'B-1234567');
    await u.click(within(modal).getByRole('button', { name: /Siguiente/ }));

    await u.selectOptions(within(modal).getByLabelText(/Coordinación de pertenencia/), 'CGTIC');
    expect(within(modal).getByText('Personal Externo (Comisionado)')).toBeInTheDocument();
    await u.click(within(modal).getByRole('button', { name: 'Mérida' }));
    await u.click(within(modal).getByRole('button', { name: 'CGO' }));
    await u.click(within(modal).getByRole('button', { name: /Dirección de Gestión de Operaciones/ }));
    await u.type(within(modal).getByLabelText(/Puesto en su coordinación de origen/), 'Analista de Redes');
    await u.click(within(modal).getByRole('button', { name: /Siguiente/ }));

    expect(within(modal).getByText(/Opcional en el alta/)).toBeInTheDocument();
    await u.click(within(modal).getByRole('button', { name: /Guardar colaborador/ }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('Lucía Itzá se agregó al directorio');
    expect(enrutador.state.location.search).toBe('?pagina=2');
    const nueva = await waitFor(() => {
      const t = credenciales().find((b) => b.getAttribute('aria-label')?.startsWith('Lucía Itzá'));
      if (!t) throw new Error('La credencial nueva aún no está en pantalla');
      return t;
    });
    expect(nueva).toHaveAccessibleName(/^Lucía Itzá, Comisionado · de CGTIC, Analista de Redes/);
    expect(nueva).toHaveClass('new');
  });
});
