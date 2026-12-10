/**
 * Reglas del Organigrama: ocupación de plazas por nodo, estadísticas por rama,
 * búsqueda y filtro por tipo de plaza, y vinculación de maquinistas con los
 * Subgerentes A1 y A2. Funciones puras sobre el árbol del catálogo.
 */
import { PUESTOS, RAIZ_ORGANIGRAMA, plazasAutorizadas, type NodoOrganigrama } from './catalogos';
import { normalizar } from './reglas';
import type { Colaborador } from './tipos';

export type Arbol = Readonly<Record<string, NodoOrganigrama>>;
export type FiltroPlaza = '' | 'u' | 'm' | 'vac';

export const FILTROS_PLAZA: readonly { valor: FiltroPlaza; etiqueta: string }[] = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'u', etiqueta: 'Titular único' },
  { valor: 'm', etiqueta: 'Multiplaza' },
  { valor: 'vac', etiqueta: 'Con vacantes' },
];

export const TIPO_NODO: Readonly<Record<NodoOrganigrama['tipo'], string>> = {
  raiz: 'Coordinación',
  dir: 'Dirección',
  ger: 'Gerencia',
  sub: 'Subgerencia',
  pu: 'Puesto',
};

/** Colores de las direcciones en el organigrama (como en el prototipo aprobado). */
export const COLOR_DIRECCION_ORGANIGRAMA: Readonly<Record<string, string>> = { dgrt: '#3A3FD1', dppo: '#8E91F0', dgo: '#17161A' };

/** Ocupantes por clave de puesto: cuentan activos, comisionados enviados (conservan su plaza) y no las bajas. */
export function ocupantesPorPuesto(colaboradores: readonly Colaborador[]): Map<string, Colaborador[]> {
  const m = new Map<string, Colaborador[]>();
  for (const c of colaboradores) {
    if (!c.puesto || c.estatus === 'baja' || c.estatus === 'fin') continue;
    m.set(c.puesto, [...(m.get(c.puesto) ?? []), c]);
  }
  return m;
}

/** Tipo de plaza del nodo (el de su puesto titular o el del propio puesto). */
export function tipoPlaza(n: NodoOrganigrama) {
  return PUESTOS[n.puesto]?.tipo ?? 'u';
}

export interface Plazas {
  /** Identificadores en orden: «U» para titular único; A1, A2… para el resto. */
  readonly codigos: readonly string[];
  readonly por: Readonly<Record<string, Colaborador>>;
  readonly autorizadas: number;
  readonly ocupadas: number;
}

/** Reparte a los ocupantes en sus plazas; quien no tenga una plaza válida toma la primera libre. */
export function plazasDe(n: NodoOrganigrama, ocupantes: ReadonlyMap<string, readonly Colaborador[]>): Plazas {
  const p = PUESTOS[n.puesto];
  const lista = ocupantes.get(n.puesto) ?? [];
  const tipo = p?.tipo ?? 'u';
  let codigos: string[];
  if (tipo === 'u') codigos = ['U'];
  else if (tipo === 't') codigos = ['A1', 'A2'];
  else {
    const mayor = Math.max(0, ...lista.map((c) => (/^A\d+$/.test(c.plaza) ? Number.parseInt(c.plaza.slice(1), 10) : 0)));
    const total = Math.max(p ? plazasAutorizadas(p) : 1, mayor);
    codigos = Array.from({ length: total }, (_, i) => `A${i + 1}`);
  }
  const por: Record<string, Colaborador> = {};
  const sueltos: Colaborador[] = [];
  for (const c of lista) {
    const codigo = tipo === 'u' ? 'U' : c.plaza;
    if (codigos.includes(codigo) && !por[codigo]) por[codigo] = c;
    else sueltos.push(c);
  }
  for (const c of sueltos) {
    const libre = codigos.find((k) => !por[k]);
    if (libre) por[libre] = c;
  }
  return { codigos, por, autorizadas: codigos.length, ocupadas: Object.keys(por).length };
}

export interface Estadistica {
  readonly puestos: number;
  readonly unidades: number;
  readonly autorizadas: number;
  readonly ocupadas: number;
}

/** Totales de la rama: el nodo y todos sus descendientes. */
export function estadistica(arbol: Arbol, id: string, ocupantes: ReadonlyMap<string, readonly Colaborador[]>): Estadistica {
  const n = arbol[id];
  if (!n) return { puestos: 0, unidades: 0, autorizadas: 0, ocupadas: 0 };
  const pl = plazasDe(n, ocupantes);
  let r = { puestos: n.tipo === 'pu' ? 1 : 0, unidades: n.tipo === 'pu' ? 0 : 1, autorizadas: pl.autorizadas, ocupadas: pl.ocupadas };
  for (const h of n.hijos) {
    const e = estadistica(arbol, h, ocupantes);
    r = { puestos: r.puestos + e.puestos, unidades: r.unidades + e.unidades, autorizadas: r.autorizadas + e.autorizadas, ocupadas: r.ocupadas + e.ocupadas };
  }
  return r;
}

/** Nombre del titular de una unidad: «Gerencia de X» → «Gerente de X». */
export function titularDe(n: NodoOrganigrama): string {
  return PUESTOS[n.puesto]?.nombre ?? n.nombre;
}

export interface Coincidencias {
  /** Nodos visibles: coinciden, contienen coincidencias o son contexto de una unidad que coincide. */
  readonly visibles: ReadonlySet<string>;
  /** Nodos que coinciden por sí mismos. */
  readonly aciertos: ReadonlySet<string>;
}

/**
 * Búsqueda por nombre de unidad o de titular (sin acentos, todas las palabras)
 * y filtro por tipo de plaza. Si una unidad coincide por texto, se muestra completa.
 */
export function buscarEnOrganigrama(
  arbol: Arbol,
  busqueda: string,
  filtro: FiltroPlaza,
  ocupantes: ReadonlyMap<string, readonly Colaborador[]>,
  raiz = RAIZ_ORGANIGRAMA,
): Coincidencias | null {
  const q = normalizar(busqueda.trim());
  if (!q && !filtro) return null;
  const palabras = q ? q.split(/\s+/) : [];
  const visibles = new Set<string>();
  const aciertos = new Set<string>();
  const coincide = (n: NodoOrganigrama) => {
    const tipo = tipoPlaza(n);
    if (filtro === 'u' && tipo !== 'u') return false;
    if (filtro === 'm' && tipo === 'u') return false;
    if (filtro === 'vac') {
      const p = plazasDe(n, ocupantes);
      if (p.ocupadas >= p.autorizadas) return false;
    }
    if (!palabras.length) return true;
    const pajar = normalizar(`${n.nombre} ${titularDe(n)}`);
    return palabras.every((w) => pajar.includes(w));
  };
  const todo = (id: string) => {
    visibles.add(id);
    arbol[id]?.hijos.forEach(todo);
  };
  const recorrer = (id: string): boolean => {
    const n = arbol[id];
    if (!n) return false;
    let alguno = false;
    for (const h of n.hijos) if (recorrer(h)) alguno = true;
    const si = coincide(n);
    if (si) {
      aciertos.add(id);
      if (palabras.length && n.tipo !== 'pu') n.hijos.forEach(todo);
    }
    if (si || alguno) visibles.add(id);
    return si || alguno || visibles.has(id);
  };
  recorrer(raiz);
  return { visibles, aciertos };
}

/** Cuántos aciertos hay dentro de una rama. */
export function aciertosEn(arbol: Arbol, id: string, aciertos: ReadonlySet<string>): number {
  const n = arbol[id];
  if (!n) return 0;
  return (aciertos.has(id) ? 1 : 0) + n.hijos.reduce((s, h) => s + aciertosEn(arbol, h, aciertos), 0);
}

/** Ruta de ancestros desde la raíz (sin incluir el nodo). */
export function rutaDe(arbol: Arbol, id: string): NodoOrganigrama[] {
  const r: NodoOrganigrama[] = [];
  let p = arbol[arbol[id]?.padre ?? ''];
  while (p) {
    r.unshift(p);
    p = arbol[p.padre];
  }
  return r;
}

/** Dirección a la que pertenece un nodo (vacío para la raíz). */
export function direccionDe(arbol: Arbol, id: string): string {
  let n = arbol[id];
  while (n && n.tipo !== 'dir') n = arbol[n.padre];
  return n?.id ?? '';
}

/** Contenido de una rama: «2 gerencias · 4 subgerencias · 9 puestos». */
export function contenidoDe(arbol: Arbol, id: string): string {
  const cuenta: Partial<Record<NodoOrganigrama['tipo'], number>> = {};
  const recorrer = (k: string) =>
    arbol[k]?.hijos.forEach((h) => {
      const t = arbol[h]?.tipo;
      if (t) cuenta[t] = (cuenta[t] ?? 0) + 1;
      recorrer(h);
    });
  recorrer(id);
  const nombres: Record<string, [string, string]> = { dir: ['dirección', 'direcciones'], ger: ['gerencia', 'gerencias'], sub: ['subgerencia', 'subgerencias'], pu: ['puesto', 'puestos'] };
  return (['dir', 'ger', 'sub', 'pu'] as const)
    .filter((t) => cuenta[t])
    .map((t) => `${cuenta[t]} ${nombres[t]![cuenta[t] === 1 ? 0 : 1]}`)
    .join(' · ');
}

export interface Vinculo {
  readonly codigo: 'A1' | 'A2';
  readonly subgerente: Colaborador | undefined;
  readonly maquinistas: readonly Colaborador[];
}

/**
 * Vinculación de maquinistas con los Subgerentes A1 y A2. Aplica al nodo de la
 * subgerencia con dos titulares o a su puesto vinculado; en otro caso, null.
 */
export function vinculacion(arbol: Arbol, id: string, ocupantes: ReadonlyMap<string, readonly Colaborador[]>): Vinculo[] | null {
  const n = arbol[id];
  if (!n) return null;
  const sub = tipoPlaza(n) === 't' ? n : tipoPlaza(n) === 'q' ? arbol[n.padre] : undefined;
  if (!sub || tipoPlaza(sub) !== 't') return null;
  const ligados = (tipoPlaza(n) === 'q' ? [n] : sub.hijos.map((h) => arbol[h]).filter((h): h is NodoOrganigrama => Boolean(h) && tipoPlaza(h!) === 'q')).flatMap(
    (q) => ocupantes.get(q.puesto) ?? [],
  );
  const pl = plazasDe(sub, ocupantes);
  return (['A1', 'A2'] as const).map((codigo) => ({
    codigo,
    subgerente: pl.por[codigo],
    maquinistas: ligados.filter((c) => (c.reportaA || 'A1') === codigo),
  }));
}
