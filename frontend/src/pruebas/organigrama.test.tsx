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

const panel = () => screen.getByRole('complementary', { name: 'Detalle del organigrama' });

describe('Organigrama', () => {
  it('muestra el detalle de un nodo, guarda la selección en la URL y abre el alta en una plaza vacante', async () => {
    const { enrutador } = montarEn('/colaboradores/organigrama');
    const u = userEvent.setup();
    await screen.findByRole('region', { name: 'Organigrama de la CGOFP' });
    expect(within(panel()).getByText('CGOFP en un vistazo')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: /Enlace Técnico de Atención a Pasajeros/ }));
    expect(enrutador.state.location.search).toBe('?nodo=p_atp');
    expect(within(panel()).getByRole('heading', { name: 'Enlace Técnico de Atención a Pasajeros' })).toBeInTheDocument();

    const vacantes = within(panel()).getAllByRole('button', { name: /^Registrar colaborador en la plaza/ });
    expect(vacantes.length).toBeGreaterThan(0);
    await u.click(vacantes[0]!);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    await u.click(within(panel()).getByRole('button', { name: 'Cerrar detalle' }));
    await waitFor(() => expect(enrutador.state.location.search).toBe(''));
  });

  it('busca sin acentos y muestra el estado vacío con una salida', async () => {
    const { enrutador } = montarEn('/colaboradores/organigrama?vista=dir&dir=dppo');
    const u = userEvent.setup();
    await screen.findByRole('region', { name: 'Organigrama de la CGOFP' });
    expect(screen.getAllByRole('region', { name: /^Dirección de/ })).toHaveLength(1);

    await u.type(screen.getByRole('searchbox', { name: 'Buscar puesto o unidad' }), 'maquinista');
    expect(await screen.findByText('Ningún puesto coincide.')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: /en todo el organigrama/ }));
    expect(enrutador.state.location.search).not.toContain('vista=dir');
    expect(await screen.findByText('Subgerencia de Control de Maquinistas')).toBeInTheDocument();
  });

  it('ignora valores desconocidos de la URL', async () => {
    montarEn('/colaboradores/organigrama?plaza=zzz&nodo=nada');
    await screen.findByRole('region', { name: 'Organigrama de la CGOFP' });
    expect(screen.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByText('CGOFP en un vistazo')).toBeInTheDocument();
  });
});
