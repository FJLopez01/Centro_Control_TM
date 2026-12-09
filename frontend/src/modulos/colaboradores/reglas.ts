/**
 * Reglas de negocio del Directorio y del alta de colaboradores.
 * Funciones puras: se prueban sin interfaz y reflejan las restricciones de personal.colaborador.
 */
import {
  COORDINACION_PROPIA,
  GRADO_POR_GENERO,
  PLAZAS_PREDETERMINADAS,
  PUESTOS,
  PUESTO_SUBGERENTE_MAQUINISTAS,
  coordinacion,
  type Puesto,
} from './catalogos';
import type { CampoAlta, Colaborador, ErroresAlta, Estatus, FiltrosDirectorio, FormularioAlta } from './tipos';

/* ---------- Texto ---------- */

export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function nombreCompleto(c: Pick<Colaborador, 'nombre' | 'apellidoPaterno' | 'apellidoMaterno'>): string {
  return [c.nombre, c.apellidoPaterno, c.apellidoMaterno].filter(Boolean).join(' ');
}

export function iniciales(c: Pick<Colaborador, 'nombre' | 'apellidoPaterno'>): string {
  return ((c.nombre.charAt(0) || '') + (c.apellidoPaterno.charAt(0) || '')).toUpperCase();
}

export function nombrePuesto(c: Pick<Colaborador, 'puesto' | 'puestoOrigen'>): string {
  return c.puesto ? (PUESTOS[c.puesto]?.nombre ?? '') : c.puestoOrigen;
}

/** Personal propio con una comisión enviada sin concluir (incluye las vencidas). */
export function enviadoActivo(c: Pick<Colaborador, 'estatus' | 'comision'>): boolean {
  return c.estatus === 'act' && c.comision?.sentido === 'enviada' && !c.comision.conclusion;
}

export function etiquetaEstatus(c: Pick<Colaborador, 'estatus' | 'coordinacion' | 'comision'>): string {
  if (c.estatus === 'baja') return 'Baja';
  if (c.estatus === 'fin') return `Comisión concluida · regresó a ${c.coordinacion}`;
  if (c.estatus === 'com') return `Comisionado · de ${c.coordinacion}`;
  if (enviadoActivo(c)) return `Enviado · a ${c.comision?.coordinacion ?? ''}`;
  return 'Activo · CGOFP';
}

/** Clase visual del estatus: agrega «env» para el personal propio enviado en comisión. */
export function claseEstatus(c: Pick<Colaborador, 'estatus' | 'comision'>): Estatus | 'env' {
  return enviadoActivo(c) ? 'env' : c.estatus;
}

export const ETIQUETA_ESTATUS: Readonly<Record<Estatus, string>> = {
  act: 'Activo · CGOFP',
  com: 'Comisionado',
  baja: 'Baja',
  fin: 'Comisión concluida',
};

/* ---------- Formato de captura ---------- */

export const limpiar = {
  numero: (v: string) => v.replace(/\D/g, '').slice(0, 6),
  curp: (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 18),
  rfc: (v: string) => v.toUpperCase().replace(/[^A-ZÑ&0-9]/g, '').slice(0, 13),
  telefono: (v: string) => v.replace(/\D/g, '').slice(0, 10),
  escalon: (v: string) => v.toUpperCase().slice(0, 24),
  matricula: (v: string) => v.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12),
  correo: (v: string) => v.trim().toLowerCase(),
};

/* ---------- Validación (alineada con los CHECK de la base de datos) ---------- */

/** Patrón oficial de la CURP (igual que personal.colaborador.curp). */
export const PATRON_CURP = /^[A-Z][AEIOUX][A-Z]{2}\d{6}[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]\d$/;
export const PATRON_RFC = /^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$/;
const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Inicio de operaciones considerado por la base de datos para fecha de ingreso. */
const INGRESO_MINIMO = '2019-01-01';

function fecha(iso: string): Date {
  return new Date(`${iso}T00:00:00`);
}

export function edad(iso: string, hoy: Date): number {
  const n = fecha(iso);
  let a = hoy.getFullYear() - n.getFullYear();
  if (hoy < new Date(hoy.getFullYear(), n.getMonth(), n.getDate())) a--;
  return a;
}

export function hoyIso(hoy: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${hoy.getFullYear()}-${p(hoy.getMonth() + 1)}-${p(hoy.getDate())}`;
}

export interface InfoPlaza {
  readonly puesto: Puesto;
  /** Plaza → nombre de quien la ocupa (U = plaza única). */
  readonly ocupadas: Readonly<Record<string, string>>;
  readonly opciones: readonly string[];
  readonly unica: boolean;
  readonly ocupadaPor: string;
}

export function infoPlaza(clave: string, colaboradores: readonly Colaborador[]): InfoPlaza | null {
  const puesto = PUESTOS[clave];
  if (!puesto) return null;
  const ocupadas: Record<string, string> = {};
  for (const c of colaboradores) {
    if (c.puesto === clave && c.estatus !== 'baja') ocupadas[c.plaza || 'U'] = `${c.nombre} ${c.apellidoPaterno}`;
  }
  let opciones: string[] = [];
  if (puesto.tipo === 't') opciones = ['A1', 'A2'];
  if (puesto.tipo === 'm' || puesto.tipo === 'q') {
    const mayor = Math.max(0, ...Object.keys(ocupadas).map((k) => Number.parseInt(k.slice(1), 10) || 0));
    const total = Math.max(PLAZAS_PREDETERMINADAS, mayor + 1);
    opciones = Array.from({ length: total }, (_, i) => `A${i + 1}`);
  }
  const unica = puesto.tipo === 'u';
  return { puesto, ocupadas, opciones, unica, ocupadaPor: unica ? (ocupadas.U ?? '') : '' };
}

export function validarPaso(
  paso: number,
  f: FormularioAlta,
  colaboradores: readonly Colaborador[],
  hoy: Date,
): ErroresAlta {
  const e: ErroresAlta = {};
  if (paso === 0) {
    if (!/^\d{5,6}$/.test(f.numero)) e.numero = 'Escribe 5 o 6 dígitos.';
    else if (colaboradores.some((c) => c.numero === f.numero)) e.numero = 'Este número ya está asignado a otra persona.';
    if (f.nombre.trim().length < 2) e.nombre = 'Escribe el nombre o los nombres.';
    if (f.apellidoPaterno.trim().length < 2) e.apellidoPaterno = 'Escribe el apellido paterno.';
    if (!f.genero) e.genero = 'Selecciona una opción.';
    if (!f.fechaNacimiento) e.fechaNacimiento = 'Indica la fecha de nacimiento.';
    else {
      const a = edad(f.fechaNacimiento, hoy);
      if (a < 18 || a > 75) e.fechaNacimiento = 'La edad debe estar entre 18 y 75 años.';
    }
    if (f.curp.length !== 18) e.curp = 'La CURP debe tener 18 caracteres.';
    else if (!PATRON_CURP.test(f.curp)) e.curp = 'Formato no válido. Revisa letras y números.';
    else if (colaboradores.some((c) => c.curp === f.curp)) e.curp = 'Esta CURP ya está registrada.';
    if (f.rfc.length !== 13) e.rfc = 'El RFC debe tener 13 caracteres.';
    else if (!PATRON_RFC.test(f.rfc)) e.rfc = 'Formato no válido. Revisa letras y números.';
    else if (colaboradores.some((c) => c.rfc === f.rfc)) e.rfc = 'Este RFC ya está registrado.';
    if (f.telefono.length !== 10) e.telefono = 'El teléfono debe tener 10 dígitos.';
    if (!PATRON_CORREO.test(f.correo)) e.correo = 'Escribe un correo válido.';
  }
  if (paso === 1) {
    if (!f.fechaIngreso) e.fechaIngreso = 'Indica la fecha de ingreso.';
    else if (f.fechaIngreso > hoyIso(hoy)) e.fechaIngreso = 'La fecha no puede ser futura.';
    else if (f.fechaIngreso < INGRESO_MINIMO) e.fechaIngreso = 'La fecha de ingreso debe ser a partir de 2019.';
    else if (f.fechaNacimiento && edad(f.fechaNacimiento, fecha(f.fechaIngreso)) < 18)
      e.fechaIngreso = 'Debía tener al menos 18 años en la fecha de ingreso.';
    if (!f.tipoPersonal) e.tipoPersonal = 'Selecciona Militar o Civil.';
    if (!f.contrato) e.contrato = 'Selecciona el tipo de contrato.';
    if (!f.nivel) e.nivel = 'Selecciona el nivel salarial.';
    if (f.tipoPersonal && !f.grado)
      e.grado = f.tipoPersonal === 'Militar' ? 'Selecciona el grado.' : 'Selecciona el grado académico.';
    if (f.tipoPersonal === 'Militar') {
      if (f.escalon.trim().length < 4) e.escalon = 'Indica el escalón o generación.';
      if (f.matricula.replace(/[^A-Z0-9]/g, '').length < 6) e.matricula = 'La matrícula debe tener al menos 6 caracteres.';
    }
  }
  if (paso === 2) {
    if (!f.coordinacion) e.coordinacion = 'Selecciona la coordinación.';
    if (!f.sede) e.sede = 'Selecciona la sede.';
    if (!f.denominacion) e.denominacion = 'Selecciona la denominación.';
    if (!f.direccion) e.direccion = 'Selecciona la dirección o área.';
    if (f.coordinacion === COORDINACION_PROPIA && f.direccion) {
      const info = f.puesto ? infoPlaza(f.puesto, colaboradores) : null;
      if (!info) e.puesto = 'Elige un puesto del organigrama.';
      else {
        if (info.unica && info.ocupadaPor) e.puesto = `Plaza única ocupada por ${info.ocupadaPor}.`;
        if (!info.unica && !f.plaza) e.plaza = 'Asigna el identificador de plaza.';
        if (!info.unica && f.plaza && info.ocupadas[f.plaza]) e.plaza = `La plaza ${f.plaza} ya está ocupada.`;
        if (info.puesto.tipo === 'q' && !f.reportaA) e.reportaA = 'Indica a qué subgerente reporta.';
      }
    }
    if (f.coordinacion && f.coordinacion !== COORDINACION_PROPIA && f.puestoOrigen.trim().length < 3)
      e.puestoOrigen = 'Escribe el puesto que trae de su coordinación.';
  }
  return e;
}

/** Aplica un cambio de campo con sus efectos encadenados (las reglas que el diseño aprobó). */
export function aplicarCambio<K extends keyof FormularioAlta>(
  f: FormularioAlta,
  campo: K,
  valor: FormularioAlta[K],
  colaboradores: readonly Colaborador[],
): FormularioAlta {
  const n: FormularioAlta = { ...f, [campo]: valor };
  if (campo === 'coordinacion' && (f.coordinacion === COORDINACION_PROPIA) !== (valor === COORDINACION_PROPIA)) {
    Object.assign(n, { puesto: '', plaza: '', reportaA: '', puestoOrigen: '' });
  }
  if (campo === 'direccion' && valor !== f.direccion) Object.assign(n, { puesto: '', plaza: '', reportaA: '' });
  if (campo === 'tipoPersonal' && valor !== f.tipoPersonal) Object.assign(n, { grado: '', escalon: '', matricula: '' });
  if (campo === 'genero' && n.tipoPersonal === 'Civil' && (n.genero === 'F' || n.genero === 'M')) {
    const equivalente = GRADO_POR_GENERO[n.genero][n.grado];
    if (equivalente) n.grado = equivalente;
  }
  if (campo === 'puesto') {
    n.plaza = '';
    n.reportaA = '';
    const info = infoPlaza(String(valor), colaboradores);
    if (info && !info.unica) n.plaza = info.opciones.find((o) => !info.ocupadas[o]) ?? '';
    if (info && !n.denominacion) n.denominacion = info.puesto.denominacion;
  }
  return n;
}

export function formularioVacio(): FormularioAlta {
  return {
    numero: '', nombre: '', apellidoPaterno: '', apellidoMaterno: '', genero: '', fechaNacimiento: '', curp: '', rfc: '',
    telefono: '', correo: '', fechaIngreso: '', tipoPersonal: '', contrato: '', nivel: '', grado: '', escalon: '', matricula: '',
    coordinacion: '', sede: '', denominacion: '', direccion: '', puesto: '', plaza: '', reportaA: '', puestoOrigen: '', foto: '',
    documentos: { acta: '', rfc: '', nss: '', dom: '', ine: '' },
  };
}

/** Convierte una captura validada en colaborador. Lanza si falta un dato obligatorio. */
export function colaboradorDesdeAlta(f: FormularioAlta, id: string): Colaborador {
  const { genero, tipoPersonal, contrato, nivel, sede, denominacion, direccion } = f;
  if (!genero || !tipoPersonal || !contrato || !nivel || !sede || !denominacion || !direccion) {
    throw new Error('La captura del alta está incompleta.');
  }
  const propio = f.coordinacion === COORDINACION_PROPIA;
  const militar = tipoPersonal === 'Militar';
  return {
    id, numero: f.numero, nombre: f.nombre.trim(), apellidoPaterno: f.apellidoPaterno.trim(), apellidoMaterno: f.apellidoMaterno.trim(),
    genero, fechaNacimiento: f.fechaNacimiento, curp: f.curp, rfc: f.rfc, telefono: f.telefono, correo: f.correo,
    fechaIngreso: f.fechaIngreso, tipoPersonal, contrato, nivel, grado: f.grado,
    escalon: militar ? f.escalon.trim() : '', matricula: militar ? f.matricula : '',
    coordinacion: f.coordinacion, sede, denominacion, direccion,
    puesto: propio ? f.puesto : '', plaza: propio ? f.plaza : '', reportaA: propio ? f.reportaA : '',
    puestoOrigen: propio ? '' : f.puestoOrigen.trim(),
    estatus: propio ? 'act' : 'com', fechaBaja: '', motivoBaja: '', foto: f.foto, documentos: { ...f.documentos }, comision: null,
  };
}

export function vinculo(clave: string): 'Personal Propio' | 'Personal Externo (Comisionado)' | '' {
  if (!clave) return '';
  return clave === COORDINACION_PROPIA ? 'Personal Propio' : 'Personal Externo (Comisionado)';
}

export function nombreCoordinacion(clave: string): string {
  const c = coordinacion(clave);
  return c ? `${c.clave} · ${c.nombre}` : clave;
}

/* ---------- Directorio: búsqueda, filtros y conteos ---------- */

export const FILTROS_VACIOS: FiltrosDirectorio = { busqueda: '', estatus: '', direccion: '', sede: '', denominacion: '' };

type Faceta = 'estatus' | 'direccion' | 'sede' | 'denominacion';

function coincideBusqueda(c: Colaborador, busqueda: string): boolean {
  const q = normalizar(busqueda.trim());
  if (!q) return true;
  const pajar = normalizar([nombreCompleto(c), c.numero, c.curp, nombrePuesto(c)].join(' '));
  return q.split(/\s+/).every((palabra) => pajar.includes(palabra));
}

function cumpleFacetas(c: Colaborador, f: FiltrosDirectorio, omitir?: Faceta): boolean {
  if (omitir !== 'estatus' && f.estatus && c.estatus !== f.estatus) return false;
  if (omitir !== 'direccion' && f.direccion && c.direccion !== f.direccion) return false;
  if (omitir !== 'sede' && f.sede && c.sede !== f.sede) return false;
  if (omitir !== 'denominacion' && f.denominacion && c.denominacion !== f.denominacion) return false;
  return true;
}

export function filtrarDirectorio(lista: readonly Colaborador[], f: FiltrosDirectorio): Colaborador[] {
  return lista.filter((c) => coincideBusqueda(c, f.busqueda) && cumpleFacetas(c, f));
}

/**
 * Cuántos resultados daría cada opción de una faceta, respetando la búsqueda y las demás facetas.
 * La clave '' es el total de la faceta sin filtrar.
 */
export function conteoFaceta(lista: readonly Colaborador[], f: FiltrosDirectorio, faceta: Faceta): Map<string, number> {
  const conteo = new Map<string, number>([['', 0]]);
  for (const c of lista) {
    if (!coincideBusqueda(c, f.busqueda) || !cumpleFacetas(c, f, faceta)) continue;
    conteo.set('', (conteo.get('') ?? 0) + 1);
    conteo.set(c[faceta], (conteo.get(c[faceta]) ?? 0) + 1);
  }
  return conteo;
}

/** Orden del directorio: activos y comisionados primero; luego bajas y comisiones concluidas; por apellido. */
export function ordenarDirectorio(lista: readonly Colaborador[]): Colaborador[] {
  const peso = (c: Colaborador) => (c.estatus === 'baja' || c.estatus === 'fin' ? 1 : 0);
  return [...lista].sort(
    (a, b) =>
      peso(a) - peso(b) ||
      normalizar(`${a.apellidoPaterno} ${a.apellidoMaterno} ${a.nombre}`).localeCompare(
        normalizar(`${b.apellidoPaterno} ${b.apellidoMaterno} ${b.nombre}`),
      ),
  );
}

/* ---------- Paginación ---------- */

export const POR_PAGINA = 10;

/** Ventana de hasta 5 páginas con primera/última y saltos («…»). */
export function ventanaPaginas(actual: number, total: number): (number | 'salto')[] {
  if (total <= 1) return [1];
  const inicio = Math.max(1, Math.min(actual - 2, total - 4));
  const fin = Math.min(total, inicio + 4);
  const r: (number | 'salto')[] = [];
  if (inicio > 1) {
    r.push(1);
    if (inicio > 2) r.push('salto');
  }
  for (let i = inicio; i <= fin; i++) r.push(i);
  if (fin < total) {
    if (fin < total - 1) r.push('salto');
    r.push(total);
  }
  return r;
}

export function totalPaginas(n: number): number {
  return Math.max(1, Math.ceil(n / POR_PAGINA));
}

/** Subgerentes de maquinistas vigentes por plaza (para «Reporta a»). */
export function subgerentesMaquinistas(colaboradores: readonly Colaborador[]): Record<'A1' | 'A2', string> {
  const titular = (plaza: string) => {
    const c = colaboradores.find((x) => x.puesto === PUESTO_SUBGERENTE_MAQUINISTAS && x.plaza === plaza && x.estatus !== 'baja');
    return c ? nombreCompleto(c) : 'Plaza sin titular';
  };
  return { A1: titular('A1'), A2: titular('A2') };
}

export function errorEn(errores: ErroresAlta, campo: CampoAlta): string {
  return errores[campo] ?? '';
}

