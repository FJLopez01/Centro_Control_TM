/**
 * Edición de la estructura orgánica sobre un borrador: renombrar, cambiar el tipo
 * y número de plazas, agregar unidades o puestos, validar y resumir los cambios
 * antes de guardarlos. Funciones puras; el borrador es una copia del organigrama.
 */
import { MAXIMO_PLAZAS, RAIZ_ORGANIGRAMA, nombreTitular, type Denominacion, type Estructura, type NodoOrganigrama, type TipoNodo } from './catalogos';
import { normalizar } from './reglas';
import { estadistica, plazasDe } from './reglasOrganigrama';
import type { Colaborador } from './tipos';

export type Borrador = Estructura;
type Ocupantes = ReadonlyMap<string, readonly Colaborador[]>;
export type TipoAgregable = Exclude<TipoNodo, 'raiz'>;
export type Resultado = { readonly borrador: Borrador; readonly error?: undefined } | { readonly error: string; readonly borrador?: undefined };

/** Nivel inmediato inferior y superior de cada tipo de nodo. */
export const HIJO: Readonly<Record<TipoNodo, TipoAgregable | null>> = { raiz: 'dir', dir: 'ger', ger: 'sub', sub: 'pu', pu: null };
export const PADRE: Readonly<Record<TipoAgregable, TipoNodo>> = { dir: 'raiz', ger: 'dir', sub: 'ger', pu: 'sub' };
export const NOMBRE_TIPO: Readonly<Record<TipoNodo, string>> = { raiz: 'Coordinación', dir: 'Dirección', ger: 'Gerencia', sub: 'Subgerencia', pu: 'Puesto' };
export const LARGO_NOMBRE = 140;
export const LARGO_CORTO = 40;

const editar = (b: Borrador, id: string, cambio: Partial<NodoOrganigrama>): Borrador => ({ ...b, [id]: { ...b[id]!, ...cambio } });
export const nombreDe = (n: NodoOrganigrama) => (n.tipo === 'raiz' ? (n.titular ?? '') : n.nombre);

export function etiquetaPlaza(n: Pick<NodoOrganigrama, 'plaza' | 'plazas'>): string {
  return n.plaza === 'u' ? 'Titular único' : n.plaza === 't' ? 'Dos titulares · A1 y A2' : `Multiplaza · ${n.plazas} plazas`;
}

/** La raíz cambia el nombre del puesto de su titular; las demás unidades, su propio nombre. */
export function renombrar(b: Borrador, id: string, nombre: string): Borrador {
  const n = b[id];
  if (!n) return b;
  const v = nombre.slice(0, LARGO_NOMBRE);
  return editar(b, id, n.tipo === 'raiz' ? { titular: v } : { nombre: v });
}

export function cambiarCorto(b: Borrador, id: string, corto: string): Borrador {
  return b[id] ? editar(b, id, { corto: corto.slice(0, LARGO_CORTO) }) : b;
}

/** Posición de la plaza ocupada más alta (A3 ocupada → 3). */
function mayorOcupada(n: NodoOrganigrama, ocupantes: Ocupantes): number {
  const pl = plazasDe(n, ocupantes);
  return pl.codigos.reduce((m, k, i) => (pl.por[k] ? i + 1 : m), 0);
}

/** Cambia un puesto entre titular único y multiplaza sin dejar a nadie fuera de su plaza. */
export function cambiarTipoPlaza(b: Borrador, vigente: Estructura, id: string, tipo: 'u' | 'm', ocupantes: Ocupantes): Resultado {
  const n = b[id];
  if (!n || n.tipo !== 'pu') return { borrador: b };
  if (tipo === 'u') {
    if (n.plaza === 'u') return { borrador: b };
    if (n.plaza === 'q') return { error: 'Este puesto se reparte entre los Subgerentes A1 y A2; debe conservar múltiples plazas.' };
    const ocupadas = plazasDe(n, ocupantes).ocupadas;
    if (ocupadas > 1) {
      const resto = ocupadas - 1;
      return { error: `Este puesto tiene ${ocupadas} plazas ocupadas. Para volverlo de titular único, primero reasigna o da de baja a ${resto} ${resto === 1 ? 'persona' : 'personas'}.` };
    }
    return { borrador: editar(b, id, { plaza: 'u', plazas: 1 }) };
  }
  if (n.plaza !== 'u') return { borrador: b };
  const original = vigente[id];
  return { borrador: editar(b, id, original && original.plaza !== 'u' ? { plaza: original.plaza, plazas: original.plazas } : { plaza: 'm', plazas: 4 }) };
}

/** Suma o resta plazas autorizadas; no baja de 2 ni de la plaza ocupada más alta. */
export function cambiarPlazas(b: Borrador, id: string, delta: number, ocupantes: Ocupantes): Resultado {
  const n = b[id];
  if (!n || n.plaza === 'u' || n.plaza === 't') return { borrador: b };
  const v = n.plazas + delta;
  const mayor = mayorOcupada(n, ocupantes);
  if (v < Math.max(2, mayor)) {
    return { error: mayor >= 2 ? `La plaza A${mayor} está ocupada; no puedes autorizar menos de ${mayor}.` : 'Un puesto multiplaza necesita al menos 2 plazas.' };
  }
  if (v > MAXIMO_PLAZAS) return { error: `Un puesto admite como máximo ${MAXIMO_PLAZAS} plazas (A1 … A${MAXIMO_PLAZAS}).` };
  return { borrador: editar(b, id, { plazas: v }) };
}

/** Devuelve un nodo vigente a sus datos guardados (conserva lo agregado dentro de él). */
export function restablecer(b: Borrador, vigente: Estructura, id: string): Borrador {
  const a = vigente[id];
  if (!a || !b[id]) return b;
  return editar(b, id, { nombre: a.nombre, corto: a.corto, plaza: a.plaza, plazas: a.plazas, ...(a.titular === undefined ? {} : { titular: a.titular }) });
}

/** Quita del borrador un nodo nuevo y todo lo que se agregó dentro de él. */
export function quitarNuevo(b: Borrador, vigente: Estructura, id: string): Borrador {
  const n = b[id];
  if (!n || vigente[id]) return b;
  const r: Record<string, NodoOrganigrama> = { ...b };
  const borrar = (k: string) => {
    r[k]?.hijos.forEach(borrar);
    delete r[k];
  };
  borrar(id);
  const padre = r[n.padre];
  if (padre) r[n.padre] = { ...padre, hijos: padre.hijos.filter((h) => h !== id) };
  return r;
}

/** Errores por nodo: nombre de al menos 4 caracteres, sin repetir en su nivel, y nombre corto en direcciones. */
export function erroresBorrador(b: Borrador): Record<string, string> {
  const e: Record<string, string> = {};
  for (const n of Object.values(b)) {
    const nombre = nombreDe(n).trim();
    if (nombre.length < 4) e[n.id] = 'Escribe un nombre de al menos 4 caracteres.';
    else if (n.tipo !== 'raiz' && b[n.padre]?.hijos.some((h) => h !== n.id && b[h] && normalizar(b[h].nombre.trim()) === normalizar(nombre))) {
      e[n.id] = 'Ya existe otro elemento con ese nombre en el mismo nivel.';
    } else if (n.tipo === 'dir' && !n.corto.trim()) e[n.id] = 'Escribe el nombre corto de la dirección.';
  }
  return e;
}

export interface Cambio {
  readonly id: string;
  readonly clase: 'new' | 'ren' | 'kind';
  readonly etiqueta: string;
  readonly texto: string;
  readonly impacto: string;
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const dependientes = (b: Borrador, id: string): number => b[id]?.hijos.reduce((s, h) => s + 1 + dependientes(b, h), 0) ?? 0;
const personas = (b: Borrador, id: string, ocupantes: Ocupantes): number =>
  (ocupantes.get(b[id]?.puesto ?? '')?.length ?? 0) + (b[id]?.hijos.reduce((s, h) => s + personas(b, h, ocupantes), 0) ?? 0);

/** Lista de cambios del borrador frente a la estructura vigente, con su impacto. */
export function cambiosBorrador(vigente: Estructura, b: Borrador, ocupantes: Ocupantes): Cambio[] {
  const r: Cambio[] = [];
  for (const n of Object.values(b)) {
    const a = vigente[n.id];
    const nombre = nombreDe(n);
    if (!a) {
      const padre = b[n.padre]!;
      const donde = padre.tipo === 'raiz' ? `Depende directamente del ${nombreDe(padre)}` : `Dentro de ${padre.nombre}${vigente[padre.id] ? '' : ' (también nueva)'}`;
      r.push({ id: n.id, clase: 'new', etiqueta: 'Nuevo', texto: `${NOMBRE_TIPO[n.tipo]} · ${nombre}`, impacto: donde + (n.tipo === 'pu' ? ` · ${etiquetaPlaza(n)}` : '') });
      continue;
    }
    const anterior = nombreDe(a);
    if (anterior !== nombre || a.corto !== n.corto) {
      const d = dependientes(b, n.id);
      const p = personas(b, n.id, ocupantes);
      const partes: string[] = [];
      if (n.tipo !== 'pu' && n.tipo !== 'raiz') partes.push(`El titular pasa a ser «${nombreTitular(n)}»`);
      if (d) partes.push(plural(d, 'elemento dependiente actualiza su ruta', 'elementos dependientes actualizan su ruta'));
      partes.push(p ? plural(p, 'expediente muestra el nuevo nombre', 'expedientes muestran el nuevo nombre') : 'Sin colaboradores asignados');
      r.push({ id: n.id, clase: 'ren', etiqueta: 'Renombrado', texto: anterior === nombre ? `${nombre} · nombre corto` : `${anterior}  →  ${nombre}`, impacto: partes.join(' · ') });
    }
    if (a.plaza !== n.plaza || a.plazas !== n.plazas) {
      r.push({ id: n.id, clase: 'kind', etiqueta: 'Tipo de plaza', texto: nombre, impacto: `${etiquetaPlaza(a)}  →  ${etiquetaPlaza(n)}` });
    }
  }
  return r;
}

/** Impacto de editar un nodo: dependientes, expedientes y opciones del selector de puesto del alta. */
export function impactoEdicion(b: Borrador, id: string, ocupantes: Ocupantes): { n: number; l: string }[] {
  const d = dependientes(b, id);
  const p = personas(b, id, ocupantes);
  const pu = b[id]?.tipo === 'pu';
  const opciones = pu ? 1 : 1 + estadistica(b, id, ocupantes).puestos;
  return [
    { n: d, l: d === 1 ? 'elemento dependiente cambia de ruta' : 'elementos dependientes cambian de ruta' },
    { n: p, l: p === 1 ? 'expediente refleja el nuevo nombre' : 'expedientes reflejan el nuevo nombre' },
    { n: opciones, l: pu ? 'opción del selector de puesto en el alta de colaboradores' : 'opciones del selector de puesto en el alta de colaboradores' },
  ];
}

// ---- Agregar ----

export interface CapturaEstructura {
  readonly tipo: TipoAgregable;
  /** Alinear con una unidad existente o crear también la unidad superior. */
  readonly como: 'existe' | 'nueva';
  /** Unidad a la que pertenece (como = existe). */
  readonly padre: string;
  /** Unidad de la que depende la nueva unidad superior (como = nueva). */
  readonly ancla: string;
  readonly nombrePadre: string;
  readonly cortoPadre: string;
  readonly nombre: string;
  readonly corto: string;
  readonly plaza: 'u' | 'm';
  readonly plazas: number;
  readonly denominacion: Denominacion;
  /** Filtro del selector de unidades. */
  readonly q: string;
  /** Errores visibles tras el primer intento. */
  readonly intentado: boolean;
}

export function capturaEstructuraInicial(tipo: TipoAgregable = 'pu', padre = ''): CapturaEstructura {
  return {
    tipo, como: 'existe', padre: tipo === 'dir' ? RAIZ_ORGANIGRAMA : padre, ancla: '', nombrePadre: '', cortoPadre: '',
    nombre: '', corto: '', plaza: 'u', plazas: 4, denominacion: 'Admin', q: '', intentado: false,
  };
}

/** Al cambiar el tipo o la forma, conserva solo los anclajes que siguen siendo válidos. */
export function ajustarCaptura(b: Borrador, a: CapturaEstructura, cambio: Partial<CapturaEstructura>): CapturaEstructura {
  const r = { ...a, ...cambio };
  if (r.tipo === 'dir') return { ...r, como: 'existe', padre: RAIZ_ORGANIGRAMA };
  const superior = PADRE[r.tipo];
  const padre = b[r.padre]?.tipo === superior ? r.padre : '';
  const deAncla = superior === 'raiz' ? null : PADRE[superior];
  const ancla = deAncla === 'raiz' ? RAIZ_ORGANIGRAMA : b[r.ancla]?.tipo === deAncla ? r.ancla : '';
  return { ...r, padre, ancla };
}

export type ErroresCaptura = Partial<Record<'padre' | 'ancla' | 'nombrePadre' | 'cortoPadre' | 'nombre' | 'corto', string>>;

const repetido = (b: Borrador, padre: string, nombre: string) => b[padre]?.hijos.some((h) => b[h] && normalizar(b[h].nombre.trim()) === normalizar(nombre)) ?? false;

export function erroresCaptura(b: Borrador, a: CapturaEstructura): ErroresCaptura {
  const e: ErroresCaptura = {};
  const superior = a.tipo === 'dir' ? null : PADRE[a.tipo];
  const nombre = a.nombre.trim();
  if (superior) {
    if (a.como === 'existe' && !a.padre) e.padre = `Elige la ${NOMBRE_TIPO[superior].toLowerCase()} a la que pertenece.`;
    if (a.como === 'nueva') {
      if (!a.ancla) e.ancla = 'Elige dónde nace la nueva jerarquía.';
      if (a.nombrePadre.trim().length < 4) e.nombrePadre = `Escribe el nombre de la nueva ${NOMBRE_TIPO[superior].toLowerCase()}.`;
      else if (a.ancla && repetido(b, a.ancla, a.nombrePadre.trim())) e.nombrePadre = 'Ya existe una unidad con ese nombre en ese nivel.';
      if (superior === 'dir' && !a.cortoPadre.trim()) e.cortoPadre = 'Escribe un nombre corto para la dirección.';
    }
  }
  if (nombre.length < 4) e.nombre = 'Escribe un nombre de al menos 4 caracteres.';
  else {
    const padre = a.tipo === 'dir' ? RAIZ_ORGANIGRAMA : a.como === 'existe' ? a.padre : '';
    if (padre && repetido(b, padre, nombre)) e.nombre = 'Ya existe un elemento con ese nombre en esa unidad.';
    if (a.como === 'nueva' && a.tipo !== 'dir' && normalizar(nombre) === normalizar(a.nombrePadre.trim())) e.nombre = 'El nombre debe ser distinto al de la unidad superior nueva.';
  }
  if (a.tipo === 'dir' && !a.corto.trim()) e.corto = 'Escribe un nombre corto para la dirección.';
  return e;
}

/** Agrega la captura al borrador (y su unidad superior si es nueva). Devuelve los ids creados. */
export function agregarAlBorrador(b: Borrador, a: CapturaEstructura): { borrador: Borrador; ids: string[] } {
  const r: Record<string, NodoOrganigrama> = { ...b };
  const ids: string[] = [];
  const crear = (tipo: TipoAgregable, nombre: string, padre: string, extra: Partial<NodoOrganigrama>) => {
    let k = 1;
    while (r[`x${tipo}${k}`]) k++;
    const id = `x${tipo}${k}`;
    const raiz = r[RAIZ_ORGANIGRAMA]!;
    const numero = tipo === 'dir' ? String(Math.max(0, ...raiz.hijos.map((h) => Number(r[h]?.numero) || 0)) + 1) : '';
    r[id] = {
      id, tipo, nombre: nombre.trim(), corto: '', numero, puesto: tipo === 'dir' ? `${id}_dir` : id, padre, hijos: [],
      plaza: 'u', plazas: 1, denominacion: 'Admin', ...extra,
    };
    const p = r[padre]!;
    r[padre] = { ...p, hijos: [...p.hijos, id] };
    ids.push(id);
    return id;
  };
  let padre = a.tipo === 'dir' ? RAIZ_ORGANIGRAMA : a.padre;
  if (a.tipo !== 'dir' && a.como === 'nueva') {
    const superior = PADRE[a.tipo] as TipoAgregable;
    padre = crear(superior, a.nombrePadre, a.ancla, superior === 'dir' ? { corto: a.cortoPadre.trim() } : {});
  }
  const extra: Partial<NodoOrganigrama> =
    a.tipo === 'pu' ? { plaza: a.plaza, plazas: a.plaza === 'u' ? 1 : a.plazas, denominacion: a.denominacion } : a.tipo === 'dir' ? { corto: a.corto.trim() } : {};
  crear(a.tipo, a.nombre, padre, extra);
  return { borrador: r, ids };
}

/**
 * Plazas que cambian al guardar: quien ocupa un puesto que pasó a titular único
 * queda en la plaza única y, en un multiplaza, en la plaza que le corresponde.
 */
export function reubicaciones(colaboradores: readonly Colaborador[], b: Estructura, ocupantes: Ocupantes): Colaborador[] {
  const r: Colaborador[] = [];
  for (const n of Object.values(b)) {
    const pl = plazasDe(n, ocupantes);
    for (const [codigo, c] of Object.entries(pl.por)) {
      const plaza = codigo === 'U' ? '' : codigo;
      if (c.plaza !== plaza && colaboradores.some((x) => x.id === c.id)) r.push({ ...c, plaza });
    }
  }
  return r;
}
