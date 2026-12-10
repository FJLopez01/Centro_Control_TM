import { describe, expect, it } from 'vitest';
import { enviadoActivo } from '../modulos/colaboradores/reglas';
import { FILTROS_TABLERO, calcularTablero, esVigente, porcentaje } from '../modulos/colaboradores/tablero';
import { generarPlantilla, sembrarComisiones } from '../servicios/local/colaboradores';

const lista = sembrarComisiones(generarPlantilla(), '2026-12-09');

describe('Dashboard · tablero', () => {
  it('vigentes = activos + recibidos; los enviados y las bajas no suman', () => {
    const t = calcularTablero(lista, FILTROS_TABLERO);
    expect(t.vigentes).toBe(t.activos + t.recibidos);
    expect(t.vigentes).toBe(lista.filter(esVigente).length);
    expect(t.recibidos).toBe(lista.filter((c) => c.estatus === 'com').length);
    expect(t.enviados).toBe(lista.filter(enviadoActivo).length);
    expect(lista.filter((c) => c.estatus === 'baja').some(esVigente)).toBe(false);
    expect(t.origen.reduce((s, r) => s + r.cantidad, 0)).toBe(t.recibidos);
    expect(t.destino.reduce((s, r) => s + r.cantidad, 0)).toBe(t.enviados);
  });

  it('cada desglose ignora su propio filtro y respeta los demás', () => {
    const sede = lista.find(esVigente)!.sede;
    const t = calcularTablero(lista, { ...FILTROS_TABLERO, sede, contrato: 'Estructural' });
    const base = lista.filter((c) => esVigente(c) && c.contrato === 'Estructural');
    // Sede: muestra todas las sedes del contrato elegido, no solo la elegida.
    expect(t.total.sede).toBe(base.length);
    expect(t.por.sede.get(sede)).toBe(base.filter((c) => c.sede === sede).length);
    // Contrato: muestra los dos contratos dentro de la sede elegida.
    expect(t.total.contrato).toBe(lista.filter((c) => esVigente(c) && c.sede === sede).length);
    expect(t.vigentes).toBe(base.filter((c) => c.sede === sede).length);
  });

  it('una combinación sin coincidencias deja todo en cero', () => {
    const t = calcularTablero(lista, { ...FILTROS_TABLERO, direccion: 'dppo', sede: 'Palenque' });
    expect(t.vigentes).toBe(0);
    expect(porcentaje(0, 0)).toBe(0);
  });
});
