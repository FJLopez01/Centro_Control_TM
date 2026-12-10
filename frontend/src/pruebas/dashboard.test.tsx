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

const vigentes = () => document.querySelector('.k-hero .k-n')?.getAttribute('aria-label');

describe('Dashboard', () => {
  it('cruza la información al hacer clic en un desglose y guarda los criterios en la URL', async () => {
    const { enrutador } = montarEn('/colaboradores/dashboard');
    const u = userEvent.setup();
    await screen.findByLabelText('Indicadores principales');
    const total = Number(vigentes());
    expect(total).toBeGreaterThan(0);

    await u.click(screen.getByRole('button', { name: /^Dirección de Planeación/ }));
    expect(enrutador.state.location.search).toBe('?dir=dppo');
    expect(Number(vigentes())).toBeLessThan(total);
    expect(screen.getByRole('button', { name: /^Dirección de Planeación/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Quitar filtro Dirección' })).toBeInTheDocument();

    await u.click(within(screen.getByRole('region', { name: 'Desgloses de personal' })).getByRole('button', { name: /Palenque/ }));
    expect(await screen.findByText('Nadie coincide con esta combinación.')).toBeInTheDocument();

    await u.click(screen.getAllByRole('button', { name: /Limpiar filtros/ })[0]!);
    await waitFor(() => expect(enrutador.state.location.search).toBe(''));
    expect(Number(vigentes())).toBe(total);
  });

  it('lee los criterios desde la URL e ignora valores desconocidos', async () => {
    montarEn('/colaboradores/dashboard?con=Eventual&sede=Narnia');
    await screen.findByLabelText('Indicadores principales');
    expect(screen.getByText('Eventual', { selector: '.chip' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Quitar filtro Sede' })).not.toBeInTheDocument();
  });
});
