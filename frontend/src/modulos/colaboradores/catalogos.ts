/**
 * Catálogos del módulo Colaboradores (tomados del diseño aprobado de la Línea C).
 * Al conectar el API se leerán de catalogo.* y org.*; la forma se conserva.
 */

/** Id de la unidad de nivel dirección ('cg' para la Coordinación). Abierto: la estructura es editable. */
export type DireccionId = string;
/** u = plaza única · t = dos plazas A1/A2 · m = varias plazas · q = varias plazas que reportan a un Subgerente A1/A2 */
export type TipoPlaza = 'u' | 't' | 'm' | 'q';
export type Denominacion = 'Inspector' | 'Admin' | 'SAB' | 'CGO' | 'Maquinista';
export type Sede = 'Cancún' | 'Mérida' | 'S.F. Campeche' | 'Palenque' | 'Chetumal';

export interface Direccion {
  readonly id: DireccionId;
  readonly numero: string;
  readonly corto: string;
  readonly nombre: string;
  readonly color: string;
}

export interface Puesto {
  readonly clave: string;
  readonly nombre: string;
  readonly tipo: TipoPlaza;
  readonly direccion: DireccionId;
  /** 0 titular · 1 gerencia · 2 subgerencia · 3 puesto operativo */
  readonly nivel: 0 | 1 | 2 | 3;
  readonly unidad: string;
  readonly denominacion: Denominacion;
  readonly ruta: readonly string[];
  /** Plazas autorizadas: 1 titular único, 2 para A1 y A2, o las de un multiplaza. */
  readonly plazas: number;
}

/** Puesto de Subgerente al que reportan los maquinistas (plazas A1 y A2). */
export const PUESTO_SUBGERENTE_MAQUINISTAS = 's131';
/** Número de plazas ofrecidas para puestos de varias plazas sin capacidad definida. */
export const PLAZAS_PREDETERMINADAS = 6;

interface SubRaw {
  k: string;
  n: string;
  dos?: boolean;
  pu: [string, string, TipoPlaza, Denominacion][];
}
interface GerRaw {
  k: string;
  n: string;
  sub: SubRaw[];
}
interface DirRaw extends Direccion {
  titular?: [string, string];
  ger: GerRaw[];
}

const ESTRUCTURA: DirRaw[] = [
  {
    id: 'cg', numero: '0', corto: 'Coordinación General', color: 'var(--color-dir-cg)',
    nombre: 'Coordinación General de Operación Ferroviaria de Pasajeros',
    titular: ['cg', 'Coordinador de la Operación Ferroviaria de Pasajeros'],
    ger: [],
  },
  {
    id: 'dgrt', numero: '1', corto: 'Recursos Técnicos', color: 'var(--color-dir-1)',
    nombre: 'Dirección de Gestión de Recursos Técnicos Ferroviarios de Transporte de Pasajeros',
    ger: [
      { k: 'g11', n: 'Gerencia de Gestión de Equipo Ferroviario de Pasajeros', sub: [
        { k: 's111', n: 'Subgerencia de Control de Equipo Ferroviario de Pasajeros', pu: [['p_seg', 'Enlace Técnico de Seguimiento a la Programación de Equipo Ferroviario', 'u', 'Inspector']] },
        { k: 's112', n: 'Subgerencia de Inspección y Aseguramiento Operativo del Equipo Ferroviario de Pasajeros', pu: [['p_rev', 'Enlace Técnico de Revisión Operacional del Equipo Ferroviario', 'u', 'Inspector'], ['p_est', 'Enlace Administrativo de Estadísticas de Inspección a Equipo Ferroviario', 'u', 'Inspector']] },
      ] },
      { k: 'g12', n: 'Gerencia de Gestión de Supervisores', sub: [
        { k: 's121', n: 'Subgerencia de Control de Supervisores y Especialistas', pu: [['p_atp', 'Enlace Técnico de Atención a Pasajeros', 'm', 'SAB']] },
      ] },
      { k: 'g13', n: 'Gerencia de Gestión de Maquinista', sub: [
        { k: 's131', n: 'Subgerencia de Control de Maquinistas', dos: true, pu: [['p_maq', 'Técnico Especializado de Operadores de Equipo Ferroviario de Pasajeros', 'q', 'Maquinista']] },
      ] },
    ],
  },
  {
    id: 'dppo', numero: '2', corto: 'Planeación y Programación', color: 'var(--color-dir-2)',
    nombre: 'Dirección de Planeación y Programación de Operaciones Ferroviarias de Pasajeros',
    ger: [
      { k: 'g21', n: 'Gerencia de Planeación de las Operaciones Ferroviarias de Pasajeros', sub: [
        { k: 's211', n: 'Subgerencia de Gestión de Calidad, Análisis y Estadística de Operaciones', pu: [['p_can', 'Enlace Técnico de Control y Análisis de las Operaciones Ferroviarias', 'u', 'Admin'], ['p_esf', 'Enlace Técnico de Estadísticas Ferroviarias de Pasajeros', 'u', 'Admin'], ['p_cal', 'Enlace Técnico de Control de Calidad Operacional Ferroviaria de Pasajeros', 'u', 'Admin'], ['p_rde', 'Operativo Técnico de Registro de Datos Estadísticos Ferroviaria de Pasajeros', 'u', 'Admin']] },
        { k: 's212', n: 'Subgerencia de Planificación de las Operaciones Ferroviarias de Pasajeros', pu: [['p_epl', 'Enlace Técnico de Estructura de Planeación Operacional Ferroviario de Pasajeros', 'm', 'Admin'], ['p_opl', 'Operativo Técnico de Estructura de Planeación Operacional Ferroviario de Pasajeros', 'u', 'Admin']] },
      ] },
      { k: 'g22', n: 'Gerencia de Integración y Programación de las Operaciones', sub: [
        { k: 's221', n: 'Subgerencia de Integración de las Operaciones Ferroviarias de Pasajeros', pu: [['p_int', 'Enlace Técnico de Integración de Datos Operativos Ferroviarios de Pasajeros', 'u', 'Admin'], ['p_ana', 'Operativo Técnico de Análisis de Datos en Operaciones Ferroviarias', 'u', 'Admin']] },
        { k: 's222', n: 'Subgerencia de Programación y Control de las Operaciones Ferroviarias de Pasajeros', pu: [['p_ope', 'Enlace Técnico de las Operaciones Ferroviarias de Pasajeros', 'u', 'CGO'], ['p_log', 'Enlace Técnico de Logística de las Operaciones Ferroviarias de Pasajeros', 'u', 'Admin'], ['p_spr', 'Operativo Técnico de Seguimiento de la Programación Ferroviaria de Pasajeros', 'u', 'CGO']] },
      ] },
    ],
  },
  {
    id: 'dgo', numero: '3', corto: 'Gestión de Operaciones (CGO)', color: 'var(--color-dir-3)',
    nombre: 'Dirección de Gestión de Operaciones Ferroviarias de Pasajeros (CGO)',
    ger: [
      { k: 'g31', n: 'Gerencia de Coordinación y Seguimiento de las Operaciones', sub: [
        { k: 's311', n: 'Subgerencia de Seguimiento de Operaciones Ferroviarias de Pasajeros', pu: [['p_mon', 'Enlace Administrativo de Monitoreo de Operaciones Ferroviarias', 'u', 'CGO']] },
        { k: 's312', n: 'Subgerencia de Registro y Evaluación de Operaciones Ferroviarias de Pasajeros', pu: [['p_rep', 'Enlace Técnico de Control de Reportes del Servicio Ferroviario', 'u', 'CGO'], ['p_eva', 'Enlace Administrativo de Evaluación del Servicio Ferroviario', 'u', 'CGO']] },
      ] },
      { k: 'g32', n: 'Gerencia de Control de Incidencias', sub: [
        { k: 's321', n: 'Subgerencia de Incidencias de Servicios y Operacionales', pu: [['p_val', 'Enlace Técnico de Valoración de Incidencias Ferroviarias', 'u', 'CGO'], ['p_rin', 'Enlace Técnico de Registro de Incidencias Ferroviarias de Pasajeros', 'u', 'CGO']] },
        { k: 's322', n: 'Subgerencia de Comunicación y Enlace de Operación Ferroviaria de Pasajeros', pu: [['p_com', 'Enlace Técnico de Comunicación de las Operaciones Ferroviarias', 'u', 'CGO'], ['p_ces', 'Enlace Especializado de Comunicación Estratégica de Operaciones Ferroviarias', 'u', 'CGO']] },
      ] },
    ],
  },
];

/** Plazas autorizadas de los puestos multiplaza; los demás usan PLAZAS_PREDETERMINADAS. */
const CAPACIDAD_PLAZAS: Readonly<Record<string, number>> = { p_atp: 8, p_maq: 10, p_epl: 3 };
/** Máximo de plazas de un puesto (la BD acepta códigos A1 … A99). */
export const MAXIMO_PLAZAS = 99;

/** Plazas autorizadas de un puesto. */
export function plazasAutorizadas(p: Puesto): number {
  return p.plazas;
}

export type TipoNodo = 'raiz' | 'dir' | 'ger' | 'sub' | 'pu';

/** Nodo del organigrama: unidad (con su puesto titular) o puesto de una subgerencia. */
export interface NodoOrganigrama {
  readonly id: string;
  readonly tipo: TipoNodo;
  /** Nombre de la unidad o del puesto. */
  readonly nombre: string;
  /** Nombre corto (direcciones y raíz). */
  readonly corto: string;
  readonly numero: string;
  /** Clave en PUESTOS del titular de la unidad o del propio puesto. */
  readonly puesto: string;
  readonly padre: string;
  readonly hijos: readonly string[];
  /** Tipo de plaza del titular de la unidad o del puesto. */
  readonly plaza: TipoPlaza;
  readonly plazas: number;
  readonly denominacion: Denominacion;
  /** Solo la raíz: nombre del puesto de su titular. */
  readonly titular?: string;
}
export type Estructura = Readonly<Record<string, NodoOrganigrama>>;

export const RAIZ_ORGANIGRAMA = 'cg';

/** Titular de una unidad: «Gerencia de X» → «Gerente de X»; sin ese prefijo, «Titular de la X». */
export function nombreTitular(n: Pick<NodoOrganigrama, 'tipo' | 'nombre' | 'titular'>): string {
  if (n.tipo === 'raiz') return n.titular ?? n.nombre;
  const r = { dir: [/^Direcci[oó]n de /i, 'Director de '], ger: [/^Gerencia de /i, 'Gerente de '], sub: [/^Subgerencia de /i, 'Subgerente de '] }[n.tipo as 'dir'];
  if (!r) return n.nombre;
  const [prefijo, cargo] = r as [RegExp, string];
  return prefijo.test(n.nombre) ? n.nombre.replace(prefijo, cargo) : `Titular de la ${n.nombre}`;
}

function estructuraBase(): Record<string, NodoOrganigrama> {
  const n: Record<string, NodoOrganigrama> = {};
  const [raiz, ...dirs] = ESTRUCTURA;
  if (!raiz) return n;
  const unico = { plaza: 'u' as const, plazas: 1, denominacion: 'Admin' as const };
  n[raiz.id] = { id: raiz.id, tipo: 'raiz', nombre: raiz.nombre, corto: raiz.corto, numero: raiz.numero, puesto: raiz.titular?.[0] ?? raiz.id, padre: '', hijos: dirs.map((d) => d.id), ...unico, titular: raiz.titular?.[1] ?? '' };
  for (const d of dirs) {
    n[d.id] = { id: d.id, tipo: 'dir', nombre: d.nombre, corto: d.corto, numero: d.numero, puesto: `${d.id}_dir`, padre: raiz.id, hijos: d.ger.map((g) => g.k), ...unico };
    for (const g of d.ger) {
      n[g.k] = { id: g.k, tipo: 'ger', nombre: g.n, corto: '', numero: '', puesto: g.k, padre: d.id, hijos: g.sub.map((x) => x.k), ...unico };
      for (const sb of g.sub) {
        n[sb.k] = { id: sb.k, tipo: 'sub', nombre: sb.n, corto: '', numero: '', puesto: sb.k, padre: g.k, hijos: sb.pu.map((x) => x[0]), ...(sb.dos ? { plaza: 't', plazas: 2, denominacion: 'Maquinista' } : unico) };
        for (const [clave, nombre, plaza, denominacion] of sb.pu) {
          const plazas = plaza === 'u' ? 1 : (CAPACIDAD_PLAZAS[clave] ?? PLAZAS_PREDETERMINADAS);
          n[clave] = { id: clave, tipo: 'pu', nombre, corto: '', numero: '', puesto: clave, padre: sb.k, hijos: [], plaza, plazas, denominacion };
        }
      }
    }
  }
  return n;
}
/** Estructura de la CGOFP tal como la define el diseño aprobado (antes de cualquier edición). */
export const ESTRUCTURA_BASE: Estructura = estructuraBase();

const NIVEL: Readonly<Record<TipoNodo, Puesto['nivel']>> = { raiz: 0, dir: 0, ger: 1, sub: 2, pu: 3 };
const UNIDAD: Readonly<Partial<Record<TipoNodo, string>>> = { raiz: 'Titular de la Coordinación', dir: 'Titular de la Dirección', pu: 'Puesto de la subgerencia' };

/** Deriva puestos, direcciones y el orden de puestos por dirección a partir del árbol. */
function derivar(e: Estructura) {
  const puestos: Record<string, Puesto> = {};
  const arbol: Record<string, string[]> = {};
  const direcciones: Direccion[] = [];
  const raiz = e[RAIZ_ORGANIGRAMA];
  if (!raiz) return { puestos, arbol, direcciones };
  const visitar = (n: NodoOrganigrama, dir: string, ruta: string[], filas: string[]) => {
    const r = n.tipo === 'pu' ? ruta : [...ruta, n.nombre];
    puestos[n.puesto] = {
      clave: n.puesto, nombre: nombreTitular(n), tipo: n.plaza, direccion: dir, nivel: NIVEL[n.tipo],
      unidad: UNIDAD[n.tipo] ?? n.nombre, denominacion: n.denominacion, ruta: r, plazas: n.plazas,
    };
    filas.push(n.puesto);
    if (n.tipo !== 'raiz') n.hijos.forEach((h) => e[h] && visitar(e[h], dir, r, filas));
  };
  direcciones.push({ id: raiz.id, numero: raiz.numero, corto: raiz.corto, nombre: raiz.nombre, color: 'var(--color-dir-cg)' });
  visitar(raiz, raiz.id, [], (arbol[raiz.id] = []));
  for (const id of raiz.hijos) {
    const d = e[id];
    if (!d) continue;
    direcciones.push({ id, numero: d.numero, corto: d.corto, nombre: d.nombre, color: Number(d.numero) <= 3 ? `var(--color-dir-${d.numero})` : '#F2B33D' });
    visitar(d, id, [], (arbol[id] = []));
  }
  return { puestos, arbol, direcciones };
}

// shortcut: los catálogos son módulos que se reemplazan en sitio al guardar la estructura; con el API pasarán a un contexto.
const puestos: Record<string, Puesto> = {};
const arbolPuestos: Record<string, readonly string[]> = {};
const direcciones: Direccion[] = [];
const organigrama: Record<string, NodoOrganigrama> = {};

export const PUESTOS: Readonly<Record<string, Puesto>> = puestos;
/** Puestos de cada dirección en orden jerárquico (para el selector de puesto). */
export const ARBOL_PUESTOS: Readonly<Record<DireccionId, readonly string[]>> = arbolPuestos;
export const DIRECCIONES: readonly Direccion[] = direcciones;
/** Organigrama vigente de la CGOFP indexado por id; la raíz es «cg». */
export const ORGANIGRAMA: Estructura = organigrama;

/** Sustituye la estructura vigente (null vuelve a la base) y reconstruye los catálogos derivados. */
export function aplicarEstructura(e: Estructura | null): void {
  const nueva = e ?? ESTRUCTURA_BASE;
  const d = derivar(nueva);
  const reemplazar = <T,>(destino: Record<string, T>, origen: Readonly<Record<string, T>>) => {
    for (const k of Object.keys(destino)) delete destino[k];
    Object.assign(destino, origen);
  };
  reemplazar(organigrama, nueva);
  reemplazar(puestos, d.puestos);
  reemplazar(arbolPuestos, d.arbol);
  direcciones.splice(0, direcciones.length, ...d.direcciones);
}
aplicarEstructura(null);

export const SEDES: readonly Sede[] = ['Cancún', 'Mérida', 'S.F. Campeche', 'Palenque', 'Chetumal'];

export const DENOMINACIONES: readonly Denominacion[] = ['Inspector', 'Admin', 'SAB', 'CGO', 'Maquinista'];
export const COLOR_DENOMINACION: Readonly<Record<Denominacion, readonly [fondo: string, texto: string]>> = {
  Inspector: ['#3A3FD1', '#fff'],
  Admin: ['#17161A', '#fff'],
  SAB: ['#D9DAFB', '#17161A'],
  CGO: ['#F3E6CF', '#17161A'],
  Maquinista: ['#F2B33D', '#17161A'],
};

export interface Coordinacion {
  readonly clave: string;
  readonly nombre: string;
  readonly unidad: string;
}
/** Coordinación propia: define el vínculo «Personal Propio». */
export const COORDINACION_PROPIA = 'CGOFP';
export const COORDINACIONES: readonly Coordinacion[] = [
  { clave: 'CGMIF', nombre: 'Coordinación General de Mantenimiento de Infraestructura Ferroviaria', unidad: 'Unidad de Administración de Infraestructura' },
  { clave: 'CGMSF', nombre: 'Coordinación General de Mantenimiento de Sistemas Ferroviarios', unidad: 'Unidad de Administración de Infraestructura' },
  { clave: 'CGSyCF', nombre: 'Coordinación General de Seguridad y Circulación Ferroviaria', unidad: 'Unidad de Administración de Infraestructura' },
  { clave: 'CGGIF', nombre: 'Coordinación General Gestión de Infraestructura Ferroviaria', unidad: 'Unidad de Administración de Infraestructura' },
  { clave: 'CGF', nombre: 'Coordinación General de Finanzas', unidad: 'Unidad de Administración y Finanzas' },
  { clave: 'CGRH', nombre: 'Coordinación General de Recursos Humanos', unidad: 'Unidad de Administración y Finanzas' },
  { clave: 'CGRMySG', nombre: 'Coordinación General de Recursos Materiales y Servicios Generales', unidad: 'Unidad de Administración y Finanzas' },
  { clave: 'CGTIC', nombre: 'Coordinación General de Tecnologías de la Información y Comunicaciones', unidad: 'Unidad de Administración y Finanzas' },
  { clave: 'CGOFP', nombre: 'Coordinación General de Operación Ferroviaria de Pasajeros', unidad: 'Unidad de Operación de Transporte Ferroviario' },
  { clave: 'CGOFC', nombre: 'Coordinación General de Operación Ferroviaria de Carga', unidad: 'Unidad de Operación de Transporte Ferroviario' },
  { clave: 'CGMEF', nombre: 'Coordinación General de Mantenimiento de Equipo Ferroviario', unidad: 'Unidad de Operación de Transporte Ferroviario' },
  { clave: 'CGEC', nombre: 'Coordinación General de Estrategia Corporativa', unidad: 'Unidad de Estrategia Corporativa y Comercial' },
  { clave: 'CGCSF', nombre: 'Coordinación General de Comercialización de Servicios Ferroviarios', unidad: 'Unidad de Estrategia Corporativa y Comercial' },
];

/** Coordinaciones agrupadas por Unidad, en el orden del catálogo. */
export function coordinacionesPorUnidad(): { unidad: string; coordinaciones: Coordinacion[] }[] {
  const grupos: { unidad: string; coordinaciones: Coordinacion[] }[] = [];
  for (const c of COORDINACIONES) {
    const g = grupos.find((x) => x.unidad === c.unidad);
    if (g) g.coordinaciones.push(c);
    else grupos.push({ unidad: c.unidad, coordinaciones: [c] });
  }
  return grupos;
}

export const NIVELES_SALARIALES = ['K22', 'M33', 'N32', 'N33', 'O33', 'P21', 'P22', 'P23', 'P31', 'P33', '9', '10', '11'] as const;
export type NivelSalarial = (typeof NIVELES_SALARIALES)[number];

export const GRADOS_MILITARES: readonly { grupo: string; grados: readonly string[] }[] = [
  { grupo: 'Generales de Guardia Nacional', grados: ['General de División', 'General de Brigada', 'General Brigadier'] },
  { grupo: 'Jefes de Guardia Nacional', grados: ['Coronel', 'Teniente Coronel', 'Mayor'] },
  { grupo: 'Oficiales de Guardia Nacional', grados: ['Capitán Primero', 'Capitán Segundo', 'Teniente', 'Subteniente'] },
  { grupo: 'Tropa de Guardia Nacional', grados: ['Sargento Primero', 'Sargento Segundo', 'Cabo', 'Soldado'] },
];

export type Genero = 'F' | 'M';
/** Grados académicos; la etiqueta se adapta al género capturado. */
export const GRADOS_ACADEMICOS: readonly { valor: string; F?: string; M?: string; X: string }[] = [
  { valor: 'C.', F: 'C. · Ciudadana', M: 'C. · Ciudadano', X: 'C. · Ciudadano(a)' },
  { valor: 'T.S.U.', F: 'T.S.U. · Técnica Superior Universitaria', M: 'T.S.U. · Técnico Superior Universitario', X: 'T.S.U. · Técnico(a) Superior Universitario(a)' },
  { valor: 'Lic.', F: 'Lic. · Licenciada', M: 'Lic. · Licenciado', X: 'Lic. · Licenciado(a)' },
  { valor: 'Ing.', F: 'Ing. · Ingeniera', M: 'Ing. · Ingeniero', X: 'Ing. · Ingeniero(a)' },
  { valor: 'Mtro.', M: 'Mtro. · Maestro', X: 'Mtro. · Maestro' },
  { valor: 'Mtra.', F: 'Mtra. · Maestra', X: 'Mtra. · Maestra' },
  { valor: 'Dr.', M: 'Dr. · Doctor', X: 'Dr. · Doctor' },
  { valor: 'Dra.', F: 'Dra. · Doctora', X: 'Dra. · Doctora' },
];
/** Equivalencias de grado académico al cambiar el género. */
export const GRADO_POR_GENERO: Readonly<Record<Genero, Readonly<Record<string, string>>>> = {
  F: { 'Mtro.': 'Mtra.', 'Dr.': 'Dra.' },
  M: { 'Mtra.': 'Mtro.', 'Dra.': 'Dr.' },
};

export const ESCALONES_SUGERIDOS = ['1/O. ELN. 2024', '2/O. ELN. 2024', '3/O. ELN. 2024', '4/O. ELN. 2024', '5/O. ELN. 2025', '6/O. ELN. 2025'];

export type DocumentoId = 'acta' | 'rfc' | 'nss' | 'dom' | 'ine';
export const DOCUMENTOS: readonly { id: DocumentoId; nombre: string }[] = [
  { id: 'acta', nombre: 'Acta de Nacimiento' },
  { id: 'rfc', nombre: 'RFC (Constancia de Situación Fiscal)' },
  { id: 'nss', nombre: 'Número del Seguro Social (NSS)' },
  { id: 'dom', nombre: 'Comprobante de Domicilio' },
  { id: 'ine', nombre: 'Identificación oficial INE' },
];

export const PASOS_ALTA = [
  { titulo: 'Identificación', detalle: 'Datos personales' },
  { titulo: 'Laboral', detalle: 'Ingreso y contrato' },
  { titulo: 'Organización', detalle: 'Adscripción y puesto' },
  { titulo: 'Expediente', detalle: 'Documentos opcionales' },
] as const;

export function direccion(id: DireccionId): Direccion {
  const d = DIRECCIONES.find((x) => x.id === id);
  if (!d) throw new Error(`Dirección desconocida: ${id}`);
  return d;
}

export function coordinacion(clave: string): Coordinacion | undefined {
  return COORDINACIONES.find((c) => c.clave === clave);
}
