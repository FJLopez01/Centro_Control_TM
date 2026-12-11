import { describe, expect, it } from 'vitest';
import { ESTRUCTURA_BASE, PUESTOS, aplicarEstructura } from '../modulos/colaboradores/catalogos';
import {
  agregarAlBorrador,
  ajustarCaptura,
  cambiarPlazas,
  cambiarTipoPlaza,
  cambiosBorrador,
  capturaEstructuraInicial,
  erroresBorrador,
  erroresCaptura,
  quitarNuevo,
  renombrar,
  restablecer,
  reubicaciones,
} from '../modulos/colaboradores/reglasEstructura';
import { ocupantesPorPuesto } from '../modulos/colaboradores/reglasOrganigrama';
import { generarPlantilla, sembrarComisiones } from '../servicios/local/colaboradores';

const lista = sembrarComisiones(generarPlantilla(), '2026-12-09');
const ocupantes = ocupantesPorPuesto(lista);
const base = ESTRUCTURA_BASE;

describe('Organigrama · edición de la estructura', () => {
  it('renombrar una unidad cambia a su titular y se lista con su impacto', () => {
    const b = renombrar(base, 'g11', 'Gerencia de Equipo Ferroviario');
    const [c] = cambiosBorrador(base, b, ocupantes);
    expect(c?.clase).toBe('ren');
    expect(c?.impacto).toContain('«Gerente de Equipo Ferroviario»');
    expect(restablecer(b, base, 'g11')).toEqual(base);
  });

  it('valida nombres cortos, repetidos en el mismo nivel y el nombre corto de las direcciones', () => {
    expect(erroresBorrador(base)).toEqual({});
    const repetido = renombrar(base, 's112', ESTRUCTURA_BASE.s111!.nombre.toUpperCase());
    expect(erroresBorrador(repetido).s112).toMatch(/mismo nivel/);
    expect(erroresBorrador(renombrar(base, 'p_seg', 'abc')).p_seg).toMatch(/4 caracteres/);
    expect(erroresBorrador({ ...base, dgo: { ...base.dgo!, corto: ' ' } }).dgo).toMatch(/nombre corto/);
  });

  it('no deja a nadie sin plaza al cambiar el tipo o el número de plazas', () => {
    const atp = ocupantes.get('p_atp') ?? [];
    expect(atp.length).toBeGreaterThan(1);
    expect(cambiarTipoPlaza(base, base, 'p_atp', 'u', ocupantes).error).toMatch(/plazas ocupadas/);
    expect(cambiarTipoPlaza(base, base, 'p_maq', 'u', ocupantes).error).toMatch(/Subgerentes A1 y A2/);
    expect(cambiarPlazas(base, 'p_atp', -base.p_atp!.plazas, ocupantes).error).toBeTruthy();
    expect(cambiarPlazas({ ...base, p_epl: { ...base.p_epl!, plazas: 99 } }, 'p_epl', 1, ocupantes).error).toMatch(/99/);
    const r = cambiarTipoPlaza(base, base, 'p_seg', 'm', ocupantes);
    expect(r.borrador?.p_seg).toMatchObject({ plaza: 'm', plazas: 4 });
  });

  it('al guardar un titular único como multiplaza, su ocupante pasa a la plaza A1', () => {
    const b = cambiarTipoPlaza(base, base, 'p_seg', 'm', ocupantes).borrador!;
    const movidos = reubicaciones(lista, b, ocupantes);
    const ocupante = ocupantes.get('p_seg')?.[0];
    expect(ocupante).toBeDefined();
    expect(movidos).toEqual([{ ...ocupante, plaza: 'A1' }]);
    expect(reubicaciones(lista, base, ocupantes)).toEqual([]);
  });

  it('agrega una jerarquía nueva con su puesto y la quita completa del borrador', () => {
    let a = capturaEstructuraInicial('pu');
    a = ajustarCaptura(base, a, { como: 'nueva', ancla: 'g11', nombrePadre: 'Subgerencia de Seguridad', nombre: 'Enlace de Seguridad', plaza: 'm', plazas: 3 });
    expect(erroresCaptura(base, a)).toEqual({});
    const { borrador, ids } = agregarAlBorrador(base, a);
    const [sub, pu] = ids;
    expect(borrador[sub!]).toMatchObject({ tipo: 'sub', padre: 'g11', hijos: [pu] });
    expect(borrador[pu!]).toMatchObject({ tipo: 'pu', plaza: 'm', plazas: 3, puesto: pu });
    expect(borrador.g11!.hijos.at(-1)).toBe(sub);
    expect(cambiosBorrador(base, borrador, ocupantes).map((c) => c.clase)).toEqual(['new', 'new']);
    expect(quitarNuevo(borrador, base, sub!)).toEqual(base);
  });

  it('una dirección nueva se numera de forma consecutiva y entra al catálogo al aplicarse', () => {
    const a = ajustarCaptura(base, capturaEstructuraInicial('dir'), { nombre: 'Dirección de Seguridad Operativa', corto: 'Seguridad' });
    const { borrador, ids } = agregarAlBorrador(base, a);
    const id = ids[0]!;
    expect(borrador[id]?.numero).toBe('4');
    aplicarEstructura(borrador);
    expect(PUESTOS[`${id}_dir`]?.nombre).toBe('Director de Seguridad Operativa');
    aplicarEstructura(null);
    expect(PUESTOS[`${id}_dir`]).toBeUndefined();
  });

  it('pide ubicación y nombres antes de agregar', () => {
    const e = erroresCaptura(base, ajustarCaptura(base, capturaEstructuraInicial('ger'), { como: 'nueva' }));
    expect(Object.keys(e).sort()).toEqual(['cortoPadre', 'nombre', 'nombrePadre']);
    expect(erroresCaptura(base, capturaEstructuraInicial('pu')).padre).toMatch(/subgerencia/);
  });
});
