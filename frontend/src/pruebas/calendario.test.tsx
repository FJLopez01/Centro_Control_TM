import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { montarEn } from './montar';

beforeEach(() => {
  sessionStorage.setItem(
    'cgofp.sesion',
    JSON.stringify({ id: 'u-0001', nombre: 'Elena Ruiz', nombreCorto: 'Elena', iniciales: 'ER', area: 'Coordinación Operativa' }),
  );
});

describe('Vacaciones · Calendario', () => {
  it('cambia de vista y de fechas guardando todo en la URL, y abre el detalle de un periodo', async () => {
    // Un mes con periodos programados en la semilla.
    const { enrutador } = montarEn('/vacaciones/calendario?fecha=2027-02-15');
    const u = userEvent.setup();
    expect(await screen.findByRole('region', { name: 'Resumen' })).toHaveTextContent('Cambios en proceso');
    expect(screen.getByText('Febrero 2027')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Fechas siguientes' }));
    expect(enrutador.state.location.search).toBe('?fecha=2027-03-01');
    expect(screen.getByText('Marzo 2027')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Semana' }));
    expect(enrutador.state.location.search).toBe('?fecha=2027-03-01&vista=semana');
    expect(screen.getByRole('region', { name: 'Vista semanal' })).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Año' }));
    const anual = screen.getByRole('region', { name: 'Vista anual' });
    await u.click(within(anual).getByRole('button', { name: /^Mayo/ }));
    expect(enrutador.state.location.search).toBe('?fecha=2027-05-01');

    const [barra] = screen.getAllByRole('button', { name: /^[A-ZÁÉÍÓÚ][\wáéíóúñ ]+ [A-ZÁÉÍÓÚ][\wáéíóúñ]+$/ }).filter((b) => b.classList.contains('mo-ch'));
    expect(barra).toBeDefined();
    await u.click(barra!);
    const panel = screen.getByRole('dialog', { name: 'Detalle de vacaciones' });
    expect(within(panel).getByText('días efectivos')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Ver saldo del colaborador' })).toHaveAttribute('href', expect.stringMatching(/^\/vacaciones\/vacacionista\?colaborador=/));
    await u.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Detalle de vacaciones' })).not.toBeInTheDocument();
  });

  it('filtra por Dirección desde la leyenda y quita el filtro con su chip', async () => {
    const { enrutador } = montarEn('/vacaciones/calendario?vista=anio&fecha=2027-01-01');
    const u = userEvent.setup();
    const leyenda = await screen.findByRole('group', { name: 'Colores por Dirección' });
    await u.click(within(leyenda).getByRole('button', { name: /Recursos Técnicos/ }));
    expect(enrutador.state.location.search).toContain('dir=dgrt');
    await u.click(screen.getByRole('button', { name: 'Quitar filtro Dirección' }));
    expect(enrutador.state.location.search).not.toContain('dir=');

    await u.click(screen.getByRole('button', { name: 'Pendientes visibles' }));
    expect(enrutador.state.location.search).toContain('pend=0');
    expect(screen.getByRole('button', { name: 'Pendientes ocultas' })).toHaveAttribute('aria-pressed', 'false');
  });
});
