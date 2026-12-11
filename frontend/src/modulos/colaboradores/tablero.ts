/**
 * Reglas del Dashboard de Colaboradores: plantilla vigente, comisionados y desgloses
 * cruzados. Cada desglose se calcula con todos los filtros menos el suyo, para que
 * siempre muestre las alternativas disponibles. Funciones puras.
 */
import { DENOMINACIONES, DIRECCIONES, SEDES, type Denominacion } from './catalogos';
import { enviadoActivo } from './reglas';
import type { Colaborador } from './tipos';

export type DimensionTablero = 'direccion' | 'sede' | 'genero' | 'contrato' | 'tipo' | 'denominacion';
export type FiltrosTablero = Readonly<Record<DimensionTablero, string>>;

export const DIMENSIONES: readonly DimensionTablero[] = ['direccion', 'sede', 'genero', 'contrato', 'tipo', 'denominacion'];
export const FILTROS_TABLERO: FiltrosTablero = { direccion: '', sede: '', genero: '', contrato: '', tipo: '', denominacion: '' };

export const NOMBRE_DIMENSION: Readonly<Record<DimensionTablero, string>> = {
  direccion: 'Dirección',
  sede: 'Sede',
  genero: 'Género',
  contrato: 'Contrato',
  tipo: 'Tipo de personal',
  denominacion: 'Denominación',
};

/** Valores posibles por dimensión, en el orden en que se muestran. */
export const VALORES: Readonly<Record<DimensionTablero, readonly string[]>> = {
  // La estructura es editable: las direcciones se leen al momento.
  get direccion() {
    return DIRECCIONES.map((d) => d.id);
  },
  sede: SEDES,
  genero: ['F', 'M'],
  contrato: ['Estructural', 'Eventual'],
  tipo: ['Civil', 'Militar'],
  denominacion: DENOMINACIONES,
};

export function etiquetaValor(d: DimensionTablero, v: string): string {
  if (d === 'direccion') return DIRECCIONES.find((x) => x.id === v)?.corto ?? v;
  if (d === 'genero') return v === 'F' ? 'Femenino' : v === 'M' ? 'Masculino' : v;
  return v;
}

export const COLOR_CONTRATO: Readonly<Record<string, string>> = { Estructural: '#3A3FD1', Eventual: '#8E91F0' };
export const COLOR_TIPO: Readonly<Record<string, string>> = { Civil: '#3A3FD1', Militar: '#17161A' };
export const DESCRIPCION_TIPO: Readonly<Record<string, string>> = { Civil: 'Personal de origen civil', Militar: 'Personal de origen militar' };
export const COLOR_DENOMINACION_TABLERO: Readonly<Record<Denominacion, string>> = {
  Maquinista: '#F2B33D',
  SAB: '#8E91F0',
  CGO: '#C9A46A',
  Inspector: '#3A3FD1',
  Admin: '#17161A',
};
const PALETA_COORDINACION = ['#3A3FD1', '#8E91F0', '#17161A', '#F2B33D', '#C63D24', '#0F7B62', '#C9A46A', '#5E5A63'];

function valorDe(c: Colaborador, d: DimensionTablero): string {
  switch (d) {
    case 'direccion':
      return c.direccion;
    case 'sede':
      return c.sede;
    case 'genero':
      return c.genero;
    case 'contrato':
      return c.contrato;
    case 'tipo':
      return c.tipoPersonal;
    case 'denominacion':
      return c.denominacion;
  }
}

/** Plantilla vigente: activos en CGOFP más comisionados recibidos. Los enviados no suman. */
export function esVigente(c: Colaborador): boolean {
  return c.estatus === 'com' || (c.estatus === 'act' && !enviadoActivo(c));
}

function cumple(c: Colaborador, f: FiltrosTablero, salvo?: DimensionTablero): boolean {
  return DIMENSIONES.every((d) => d === salvo || !f[d] || valorDe(c, d) === f[d]);
}

function contar<T>(lista: readonly T[], clave: (x: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of lista) m.set(clave(x), (m.get(clave(x)) ?? 0) + 1);
  return m;
}

export interface Reparto {
  readonly clave: string;
  readonly cantidad: number;
  readonly color: string;
}

/** Coordinaciones de mayor a menor, con un color estable por coordinación. */
function reparto(m: Map<string, number>, colores: ReadonlyMap<string, string>): Reparto[] {
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([clave, cantidad]) => ({ clave, cantidad, color: colores.get(clave) ?? '#8F8A93' }));
}

export interface Tablero {
  readonly vigentes: number;
  readonly activos: number;
  readonly recibidos: number;
  readonly enviados: number;
  readonly origen: readonly Reparto[];
  readonly destino: readonly Reparto[];
  /** Cantidad por valor de cada dimensión (sin aplicar el filtro de esa dimensión). */
  readonly por: Readonly<Record<DimensionTablero, ReadonlyMap<string, number>>>;
  readonly total: Readonly<Record<DimensionTablero, number>>;
}

export function calcularTablero(lista: readonly Colaborador[], f: FiltrosTablero): Tablero {
  const vigentes = lista.filter(esVigente);
  const filtrados = vigentes.filter((c) => cumple(c, f));
  const recibidos = filtrados.filter((c) => c.estatus === 'com');
  const enviados = lista.filter((c) => enviadoActivo(c) && cumple(c, f));
  const claves = [...new Set([...lista.filter((c) => c.estatus === 'com').map((c) => c.coordinacion), ...lista.map((c) => c.comision?.sentido === 'enviada' ? c.comision.coordinacion : '')])]
    .filter(Boolean)
    .sort();
  const colores = new Map(claves.map((k, i) => [k, PALETA_COORDINACION[i % PALETA_COORDINACION.length] ?? '#8F8A93']));
  const por = {} as Record<DimensionTablero, Map<string, number>>;
  const total = {} as Record<DimensionTablero, number>;
  for (const d of DIMENSIONES) {
    const poblacion = vigentes.filter((c) => cumple(c, f, d));
    por[d] = contar(poblacion, (c) => valorDe(c, d));
    total[d] = poblacion.length;
  }
  return {
    vigentes: filtrados.length,
    activos: filtrados.length - recibidos.length,
    recibidos: recibidos.length,
    enviados: enviados.length,
    origen: reparto(contar(recibidos, (c) => c.coordinacion), colores),
    destino: reparto(contar(enviados, (c) => c.comision?.coordinacion ?? ''), colores),
    por,
    total,
  };
}

/** Porcentaje con un decimal; 0 si no hay total. */
export function porcentaje(n: number, total: number): number {
  return total ? Math.round((n / total) * 1000) / 10 : 0;
}

export function filtrosActivos(f: FiltrosTablero): DimensionTablero[] {
  return DIMENSIONES.filter((d) => f[d]);
}
