import { describe, expect, it } from 'vitest';
import { ORGANIGRAMA, PUESTOS, RAIZ_ORGANIGRAMA, plazasAutorizadas } from '../modulos/colaboradores/catalogos';
import {
  aciertosEn,
  buscarEnOrganigrama,
  direccionDe,
  estadistica,
  ocupantesPorPuesto,
  plazasDe,
  rutaDe,
  vinculacion,
} from '../modulos/colaboradores/reglasOrganigrama';
import type { Colaborador } from '../modulos/colaboradores/tipos';
import { generarPlantilla, sembrarComisiones } from '../servicios/local/colaboradores';

const lista = sembrarComisiones(generarPlantilla(), '2026-12-09');
const ocupantes = ocupantesPorPuesto(lista);
const nodo = (id: string) => ORGANIGRAMA[id]!;

describe('Organigrama · reglas', () => {
  it('cada puesto del catálogo aparece una sola vez en el árbol', () => {
    const claves = Object.values(ORGANIGRAMA).map((n) => n.puesto);
    expect(new Set(claves).size).toBe(claves.length);
    expect(new Set(claves)).toEqual(new Set(Object.keys(PUESTOS)));
    for (const n of Object.values(ORGANIGRAMA)) for (const h of n.hijos) expect(ORGANIGRAMA[h]?.padre).toBe(n.id);
  });

  it('las bajas no ocupan plaza y cada ocupante queda en una plaza distinta', () => {
    const conBaja = lista.find((c) => c.estatus === 'baja' && c.puesto);
    if (conBaja) expect(ocupantes.get(conBaja.puesto)?.some((c) => c.id === conBaja.id) ?? false).toBe(false);
    for (const n of Object.values(ORGANIGRAMA)) {
      const pl = plazasDe(n, ocupantes);
      expect(pl.ocupadas).toBeLessThanOrEqual(pl.autorizadas);
      expect(new Set(Object.values(pl.por).map((c) => c.id)).size).toBe(pl.ocupadas);
    }
  });

  it('plazas: titular único, A1/A2 o las autorizadas del multiplaza', () => {
    expect(plazasDe(nodo('p_seg'), new Map()).codigos).toEqual(['U']);
    expect(plazasDe(nodo('s131'), new Map()).codigos).toEqual(['A1', 'A2']);
    expect(plazasDe(nodo('p_maq'), new Map()).autorizadas).toBe(plazasAutorizadas(PUESTOS.p_maq!));
    // Una plaza registrada más allá de las autorizadas amplía la lista en lugar de perderse.
    const extra = { ...lista.find((c) => c.puesto === 'p_epl')!, plaza: 'A9' } as Colaborador;
    expect(plazasDe(nodo('p_epl'), new Map([['p_epl', [extra]]])).codigos).toHaveLength(9);
  });

  it('la estadística de la raíz suma la de sus direcciones', () => {
    const raiz = estadistica(ORGANIGRAMA, RAIZ_ORGANIGRAMA, ocupantes);
    const dirs = nodo(RAIZ_ORGANIGRAMA).hijos.map((d) => estadistica(ORGANIGRAMA, d, ocupantes));
    const propio = plazasDe(nodo(RAIZ_ORGANIGRAMA), ocupantes);
    expect(raiz.autorizadas).toBe(propio.autorizadas + dirs.reduce((s, d) => s + d.autorizadas, 0));
    expect(raiz.ocupadas).toBe(propio.ocupadas + dirs.reduce((s, d) => s + d.ocupadas, 0));
    expect(raiz.puestos).toBe(Object.values(ORGANIGRAMA).filter((n) => n.tipo === 'pu').length);
  });

  it('la búsqueda ignora acentos, conserva el contexto y muestra completa la unidad que coincide', () => {
    const r = buscarEnOrganigrama(ORGANIGRAMA, 'gestion maquinista', '', ocupantes)!;
    expect(r.aciertos.has('g13')).toBe(true);
    expect(r.visibles.has('dgrt')).toBe(true);
    expect(r.visibles.has('p_maq')).toBe(true);
    expect(r.visibles.has('dppo')).toBe(false);
    expect(aciertosEn(ORGANIGRAMA, 'dppo', r.aciertos)).toBe(0);
    expect(buscarEnOrganigrama(ORGANIGRAMA, '', '', ocupantes)).toBeNull();
  });

  it('el filtro de vacantes solo deja nodos con plazas libres', () => {
    const r = buscarEnOrganigrama(ORGANIGRAMA, '', 'vac', ocupantes)!;
    for (const id of r.aciertos) {
      const pl = plazasDe(nodo(id), ocupantes);
      expect(pl.ocupadas).toBeLessThan(pl.autorizadas);
    }
    const multi = buscarEnOrganigrama(ORGANIGRAMA, '', 'm', ocupantes)!;
    expect([...multi.aciertos].every((id) => PUESTOS[nodo(id).puesto]?.tipo !== 'u')).toBe(true);
  });

  it('ruta y dirección de un puesto', () => {
    expect(rutaDe(ORGANIGRAMA, 'p_maq').map((n) => n.id)).toEqual(['cg', 'dgrt', 'g13', 's131']);
    expect(direccionDe(ORGANIGRAMA, 'p_maq')).toBe('dgrt');
    expect(direccionDe(ORGANIGRAMA, RAIZ_ORGANIGRAMA)).toBe('');
  });

  it('cada maquinista queda vinculado a un solo Subgerente', () => {
    const v = vinculacion(ORGANIGRAMA, 's131', ocupantes)!;
    const maquinistas = ocupantes.get('p_maq') ?? [];
    expect(v.map((x) => x.codigo)).toEqual(['A1', 'A2']);
    expect(v.reduce((s, x) => s + x.maquinistas.length, 0)).toBe(maquinistas.length);
    expect(vinculacion(ORGANIGRAMA, 'p_maq', ocupantes)).toEqual(v);
    expect(vinculacion(ORGANIGRAMA, 'p_seg', ocupantes)).toBeNull();
  });
});
