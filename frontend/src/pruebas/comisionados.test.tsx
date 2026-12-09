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

const filas = () => document.querySelectorAll('.cm-row');

describe('Comisionados', () => {
  it('muestra recibidos activos, cambia a enviados y filtra concluidas', async () => {
    const { enrutador } = montarEn('/colaboradores/comisionados');
    const u = userEvent.setup();
    expect(await screen.findByText('6 comisionados recibidos')).toBeInTheDocument();
    expect(screen.getByLabelText('Saldo neto de comisiones')).toHaveTextContent('+2');

    await u.click(screen.getByRole('tab', { name: /Enviados/ }));
    expect(enrutador.state.location.search).toBe('?vista=env');
    expect(screen.getByText('4 comisionados enviados')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: /^Concluidas/ }));
    expect(screen.getByText('2 comisionados enviados')).toBeInTheDocument();
    expect(filas()).toHaveLength(2);
  });

  it('envía a una persona propia en comisión en 3 pasos', async () => {
    montarEn('/colaboradores/comisionados?vista=env');
    const u = userEvent.setup();
    await screen.findByText('4 comisionados enviados');
    await u.click(screen.getByRole('button', { name: /Enviar colaborador en comisión/ }));
    const modal = screen.getByRole('dialog', { name: 'Comisión' });

    const opciones = within(modal).getAllByRole('option');
    const nombre = opciones[0]?.querySelector('b')?.textContent ?? '';
    await u.click(opciones[0]!);

    await u.click(within(modal).getByRole('button', { name: 'Continuar' }));
    expect(within(modal).getByText('Elige la coordinación destino.')).toBeInTheDocument();

    await u.selectOptions(within(modal).getByLabelText(/Coordinación destino/), 'CGTIC');
    await u.type(within(modal).getByLabelText(/^Término/), '2027-06-30');
    await u.type(within(modal).getByLabelText(/Oficio de comisión/), 'OF-CGOFP/2026/300');
    await u.click(within(modal).getByRole('button', { name: 'Continuar' }));

    expect(within(modal).getByText('Revisa el movimiento antes de aplicarlo')).toBeInTheDocument();
    expect(within(modal).getByText('Enviado · a CGTIC')).toBeInTheDocument();
    await u.click(within(modal).getByRole('button', { name: 'Aplicar movimiento' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent(/^Comisión registrada · /);
    expect(screen.getByText('5 comisionados enviados')).toBeInTheDocument();
    expect(screen.getByLabelText(`Ver expediente de ${nombre}`, { selector: '.cm-id' }).closest('.cm-row')).toHaveClass('new');
  });

  it('concluye la comisión de un recibido y la deja en concluidas', async () => {
    montarEn('/colaboradores/comisionados');
    const u = userEvent.setup();
    await screen.findByText('6 comisionados recibidos');
    const primera = filas()[0] as HTMLElement;
    await u.click(within(primera).getByRole('button', { name: 'Concluir' }));
    const modal = screen.getByRole('dialog', { name: 'Comisión' });
    expect(within(modal).getByRole('button', { name: 'Concluir comisión' })).toHaveAttribute('aria-pressed', 'true');
    await u.click(within(modal).getByRole('button', { name: 'Continuar' }));
    await u.click(within(modal).getByRole('button', { name: 'Aplicar movimiento' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^Comisión concluida · /));
    expect(screen.getByText('5 comisionados recibidos')).toBeInTheDocument();
    expect(screen.getByLabelText('Saldo neto de comisiones')).toHaveTextContent('+1');
  });
});
