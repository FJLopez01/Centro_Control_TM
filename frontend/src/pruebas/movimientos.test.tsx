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

const filas = () => document.querySelectorAll('.mv-tl li');

describe('Movimientos', () => {
  it('pone a un colaborador en foco y filtra la bitácora por tipo y por persona', async () => {
    const { enrutador } = montarEn('/colaboradores/movimientos');
    const u = userEvent.setup();
    expect(await screen.findByText('20 movimientos')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: /^Bajas/ }));
    expect(enrutador.state.location.search).toBe('?tipo=baja');
    expect(filas().length).toBeGreaterThan(0);
    for (const li of filas()) expect(li).toHaveTextContent(/^.*Baja/);

    await u.type(screen.getByLabelText('Buscar colaborador'), 'Fernando Dzul');
    await u.click(await screen.findByRole('option', { name: /Fernando Dzul Uc/ }));
    expect(enrutador.state.location.search).toMatch(/foco=/);
    expect(screen.getByRole('button', { name: 'Ver expediente' })).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: /^Todos/ }));
    await u.click(screen.getByRole('button', { name: 'Solo Fernando Dzul' }));
    expect(screen.getByText('1 movimiento')).toBeInTheDocument();
  });

  it('da de baja con confirmación por número de empleado y lo registra en la bitácora', async () => {
    const { enrutador } = montarEn('/colaboradores/movimientos');
    const u = userEvent.setup();
    await screen.findByText('20 movimientos');
    await u.click(screen.getByRole('button', { name: /Dar de baja/ }));
    const modal = screen.getByRole('dialog', { name: 'Dar de baja' });

    const opcion = within(modal).getAllByRole('option')[0]!;
    const numero = /N\.º (\d+)/.exec(opcion.textContent ?? '')?.[1] ?? '';
    await u.click(opcion);
    await u.click(within(modal).getByRole('button', { name: 'Continuar' }));
    expect(within(modal).getByText('Selecciona el motivo de la baja.')).toBeInTheDocument();

    await u.selectOptions(within(modal).getByLabelText(/Motivo de la baja/), 'Jubilación');
    await u.click(within(modal).getByRole('button', { name: 'Continuar' }));
    const confirmar = within(modal).getByRole('button', { name: 'Confirmar baja' });
    expect(confirmar).toBeDisabled();

    await u.type(within(modal).getByLabelText(/para confirmar la baja/), '1'.repeat(numero.length));
    expect(within(modal).getByText(/El número no coincide/)).toBeInTheDocument();
    await u.clear(within(modal).getByLabelText(/para confirmar la baja/));
    await u.type(within(modal).getByLabelText(/para confirmar la baja/), numero);
    expect(confirmar).toBeEnabled();
    await u.click(confirmar);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent(/^Baja aplicada · /);
    expect(screen.getByText('21 movimientos')).toBeInTheDocument();
    expect(filas()[0]).toHaveClass('new');
    expect(filas()[0]).toHaveTextContent(/Baja · Jubilación/);
    expect(enrutador.state.location.search).toMatch(/foco=/);
    await waitFor(() => expect(document.querySelector('.mv-act.edit')).toHaveAttribute('aria-disabled', 'true'));
  });
});
