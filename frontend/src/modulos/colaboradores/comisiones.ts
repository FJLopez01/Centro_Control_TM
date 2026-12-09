/**
 * Reglas de negocio de Comisionados: vigencias, listas recibidos/enviados y gestión de la comisión
 * (enviar, registrar vigencia, prorrogar, concluir). Funciones puras alineadas con personal.comision.
 */
import { COORDINACION_PROPIA, PUESTOS, coordinacion } from './catalogos';
import { enviadoActivo, etiquetaEstatus, nombreCompleto, normalizar } from './reglas';
import type { Colaborador, Comision } from './tipos';
import { fechaCorta } from '../../utilidades/formato';

/* ---------- Fechas ---------- */

/** Días entre dos fechas ISO (b − a). */
export function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
}

/** Fecha ISO desplazada n días. */
export function sumarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/* ---------- Vigencia ---------- */

/** Una comisión que vence en 30 días o menos se marca «Por vencer». */
export const DIAS_POR_VENCER = 30;

export type EstadoVigencia = 'sin' | 'vig' | 'pv' | 'venc' | 'conc';

export const ETIQUETA_VIGENCIA: Readonly<Record<EstadoVigencia, string>> = {
  sin: 'Sin vigencia',
  vig: 'Vigente',
  pv: 'Por vencer',
  venc: 'Vencida',
  conc: 'Concluida',
};

/** Estados que siguen contando como comisión activa (la vencida sigue activa hasta concluirla). */
const ACTIVAS: readonly EstadoVigencia[] = ['vig', 'pv', 'venc', 'sin'];

export interface Vigencia {
  readonly estado: EstadoVigencia;
  /** Días para el término (negativo si ya venció); null si no aplica. */
  readonly dias: number | null;
}

export function vigencia(com: Comision | null, hoy: string): Vigencia {
  if (!com) return { estado: 'sin', dias: null };
  if (com.conclusion) return { estado: 'conc', dias: null };
  const dias = diasEntre(hoy, com.fin);
  if (dias < 0) return { estado: 'venc', dias };
  if (dias <= DIAS_POR_VENCER) return { estado: 'pv', dias };
  return { estado: 'vig', dias };
}

export function esActiva(estado: EstadoVigencia): boolean {
  return ACTIVAS.includes(estado);
}

/** Texto bajo la barra de vigencia. */
export function textoDias(com: Comision | null, v: Vigencia): string {
  if (v.estado === 'conc') return `Concluyó el ${fechaCorta(com?.conclusion ?? '')}`;
  if (v.estado === 'sin') return 'Registra la vigencia';
  const d = v.dias ?? 0;
  if (v.estado === 'venc') return `Venció hace ${-d} ${d === -1 ? 'día' : 'días'}`;
  if (d === 0) return 'Vence hoy';
  return `Faltan ${d} ${d === 1 ? 'día' : 'días'}`;
}

/** Porcentaje transcurrido de la vigencia (0–100). */
export function avance(com: Comision | null, hoy: string): number {
  if (!com) return 0;
  const total = Math.max(1, diasEntre(com.inicio, com.fin));
  const transcurrido = diasEntre(com.inicio, com.conclusion || hoy);
  return Math.max(0, Math.min(100, Math.round((transcurrido / total) * 100)));
}

/* ---------- Listas ---------- */

export type Pestana = 'rec' | 'env';

export function esRecibido(c: Colaborador): boolean {
  if (c.coordinacion === COORDINACION_PROPIA) return false;
  return c.estatus === 'com' || c.estatus === 'fin' || (c.estatus === 'baja' && c.comision !== null);
}

export function esEnviado(c: Colaborador): boolean {
  return c.coordinacion === COORDINACION_PROPIA && c.comision?.sentido === 'enviada';
}

/** Coordinación contraparte: origen para recibidos, destino para enviados. */
export function contraparte(c: Colaborador): string {
  return c.coordinacion === COORDINACION_PROPIA ? (c.comision?.coordinacion ?? '') : c.coordinacion;
}

export type FiltroVigencia = 'act' | 'vig' | 'pv' | 'venc' | 'conc' | 'todas';
export const FILTROS_VIGENCIA: readonly { readonly valor: FiltroVigencia; readonly etiqueta: string }[] = [
  { valor: 'act', etiqueta: 'Activas' },
  { valor: 'vig', etiqueta: 'Vigentes' },
  { valor: 'pv', etiqueta: 'Por vencer' },
  { valor: 'venc', etiqueta: 'Vencidas' },
  { valor: 'conc', etiqueta: 'Concluidas' },
  { valor: 'todas', etiqueta: 'Todas' },
];

export interface FiltrosComisionados {
  readonly pestana: Pestana;
  readonly busqueda: string;
  readonly coordinacion: string;
  readonly sede: string;
  readonly vigencia: FiltroVigencia;
}

export const FILTROS_COMISIONADOS: FiltrosComisionados = { pestana: 'rec', busqueda: '', coordinacion: '', sede: '', vigencia: 'act' };

function cumpleVigencia(estado: EstadoVigencia, f: FiltroVigencia): boolean {
  if (f === 'todas') return true;
  if (f === 'act') return esActiva(estado);
  return estado === f;
}

function coincide(c: Colaborador, busqueda: string): boolean {
  const q = normalizar(busqueda.trim());
  if (!q) return true;
  const co = coordinacion(contraparte(c));
  const puesto = c.puesto ? (PUESTOS[c.puesto]?.nombre ?? '') : c.puestoOrigen;
  const pajar = normalizar([nombreCompleto(c), c.numero, co?.clave, co?.nombre, puesto, c.comision?.oficio].join(' '));
  return q.split(/\s+/).every((w) => pajar.includes(w));
}

type Faceta = 'coordinacion' | 'sede' | 'vigencia';

/** Base de la pestaña (recibidos o enviados) con la búsqueda aplicada. */
function base(lista: readonly Colaborador[], f: FiltrosComisionados): Colaborador[] {
  const enPestana = f.pestana === 'rec' ? esRecibido : esEnviado;
  return lista.filter((c) => enPestana(c) && coincide(c, f.busqueda));
}

function cumple(c: Colaborador, f: FiltrosComisionados, hoy: string, omitir?: Faceta): boolean {
  if (omitir !== 'coordinacion' && f.coordinacion && contraparte(c) !== f.coordinacion) return false;
  if (omitir !== 'sede' && f.sede && c.sede !== f.sede) return false;
  if (omitir !== 'vigencia' && !cumpleVigencia(vigencia(c.comision, hoy).estado, f.vigencia)) return false;
  return true;
}

const ORDEN: Readonly<Record<EstadoVigencia, number>> = { venc: 0, pv: 1, sin: 2, vig: 3, conc: 4 };

/** Lista filtrada; primero lo urgente (vencidas, por vencer, sin vigencia) y luego por fecha de término. */
export function filtrarComisionados(lista: readonly Colaborador[], f: FiltrosComisionados, hoy: string): Colaborador[] {
  return base(lista, f)
    .filter((c) => cumple(c, f, hoy))
    .sort((a, b) => {
      const ea = vigencia(a.comision, hoy).estado;
      const eb = vigencia(b.comision, hoy).estado;
      return ORDEN[ea] - ORDEN[eb] || (a.comision?.fin ?? '').localeCompare(b.comision?.fin ?? '');
    });
}

/** Conteo por opción de una faceta respetando búsqueda y demás filtros. La clave '' es el total. */
export function conteoComisionados(lista: readonly Colaborador[], f: FiltrosComisionados, hoy: string, faceta: Faceta): Map<string, number> {
  const m = new Map<string, number>([['', 0]]);
  const sumar = (k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const c of base(lista, f)) {
    if (!cumple(c, f, hoy, faceta)) continue;
    sumar('');
    if (faceta === 'coordinacion') sumar(contraparte(c));
    else if (faceta === 'sede') sumar(c.sede);
    else {
      const e = vigencia(c.comision, hoy).estado;
      for (const op of FILTROS_VIGENCIA) if (cumpleVigencia(e, op.valor)) sumar(op.valor);
    }
  }
  return m;
}

/** Coordinaciones contraparte presentes en la pestaña, ordenadas. */
export function coordinacionesEn(lista: readonly Colaborador[], pestana: Pestana): string[] {
  const enPestana = pestana === 'rec' ? esRecibido : esEnviado;
  return [...new Set(lista.filter(enPestana).map(contraparte))].sort();
}

export interface ResumenPestana {
  readonly activos: number;
  readonly porVencer: number;
  readonly vencidas: number;
  readonly concluidas: number;
}

export function resumen(lista: readonly Colaborador[], pestana: Pestana, hoy: string): ResumenPestana {
  const enPestana = pestana === 'rec' ? esRecibido : esEnviado;
  let activos = 0, porVencer = 0, vencidas = 0, total = 0;
  for (const c of lista) {
    if (!enPestana(c)) continue;
    total++;
    const e = vigencia(c.comision, hoy).estado;
    if (!esActiva(e)) continue;
    activos++;
    if (e === 'pv') porVencer++;
    if (e === 'venc') vencidas++;
  }
  return { activos, porVencer, vencidas, concluidas: total - activos };
}

/* ---------- Gestión de la comisión ---------- */

export type ModoComision = 'enviar' | 'vigencia' | 'prorrogar' | 'concluir';

export interface CapturaComision {
  modo: ModoComision;
  destino: string;
  inicio: string;
  fin: string;
  oficio: string;
  motivo: string;
  nuevoFin: string;
  fecha: string;
}
export type CampoComision = Exclude<keyof CapturaComision, 'modo'>;
export type ErroresComision = Partial<Record<CampoComision, string>>;

/** Comisión en curso: registrada y sin concluir. */
export function comisionEnCurso(c: Colaborador): Comision | null {
  return c.comision && !c.comision.conclusion ? c.comision : null;
}

/** Acciones posibles sobre la comisión de la persona; vacío si no se puede gestionar. */
export function modosDisponibles(c: Colaborador): ModoComision[] {
  if (c.estatus === 'baja' || c.estatus === 'fin') return [];
  const propio = c.coordinacion === COORDINACION_PROPIA;
  if (propio) return enviadoActivo(c) ? ['prorrogar', 'concluir'] : ['enviar'];
  return comisionEnCurso(c) ? ['prorrogar', 'concluir'] : ['vigencia'];
}

export function motivoNoGestionable(c: Colaborador): string {
  if (c.estatus === 'baja') return 'Ya está dado de baja.';
  if (c.estatus === 'fin') return 'Su comisión ya concluyó.';
  return '';
}

export function capturaInicial(c: Colaborador, hoy: string, preferido?: ModoComision): CapturaComision {
  const modos = modosDisponibles(c);
  const modo = preferido && modos.includes(preferido) ? preferido : (modos[0] ?? 'enviar');
  return { modo, destino: '', inicio: hoy, fin: '', oficio: '', motivo: '', nuevoFin: '', fecha: hoy };
}

export function validarComision(c: Colaborador, f: CapturaComision): ErroresComision {
  const e: ErroresComision = {};
  const actual = comisionEnCurso(c);
  const oficio = f.oficio.trim();
  if (f.modo === 'enviar' || f.modo === 'vigencia') {
    if (f.modo === 'enviar') {
      if (!f.destino) e.destino = 'Elige la coordinación destino.';
      else if (f.destino === COORDINACION_PROPIA) e.destino = 'La comisión debe ser a otra coordinación.';
    }
    if (!f.inicio) e.inicio = 'Indica la fecha de inicio.';
    else if (c.comision?.conclusion && f.inicio <= c.comision.conclusion) {
      // personal.comision no permite periodos traslapados.
      e.inicio = `Debe ser posterior a la comisión anterior (concluyó el ${fechaCorta(c.comision.conclusion)}).`;
    }
    if (!f.fin) e.fin = 'Indica la fecha de término.';
    else if (f.inicio && f.fin <= f.inicio) e.fin = 'Debe ser posterior a la fecha de inicio.';
    if (oficio.length < 4) e.oficio = 'Captura el número de oficio.';
  }
  if (f.modo === 'prorrogar') {
    if (!f.nuevoFin) e.nuevoFin = 'Indica la nueva fecha de término.';
    else if (actual && f.nuevoFin <= actual.fin) e.nuevoFin = `Debe ser posterior al ${fechaCorta(actual.fin)}.`;
    if (oficio.length < 4) e.oficio = 'Captura el oficio de la prórroga.';
  }
  if (f.modo === 'concluir') {
    if (!f.fecha) e.fecha = 'Indica la fecha de conclusión.';
    else if (actual && f.fecha < actual.inicio) e.fecha = `No puede ser anterior al inicio (${fechaCorta(actual.inicio)}).`;
  }
  return e;
}

/** Colaborador con la comisión aplicada. Supone que la captura ya pasó la validación. */
export function aplicarComision(c: Colaborador, f: CapturaComision): Colaborador {
  const oficio = f.oficio.trim();
  const actual = comisionEnCurso(c);
  switch (f.modo) {
    case 'enviar':
      return { ...c, comision: { sentido: 'enviada', coordinacion: f.destino, inicio: f.inicio, fin: f.fin, oficio, motivo: f.motivo.trim(), conclusion: '' } };
    case 'vigencia':
      return { ...c, comision: { sentido: 'recibida', coordinacion: c.coordinacion, inicio: f.inicio, fin: f.fin, oficio, motivo: '', conclusion: '' } };
    case 'prorrogar':
      return actual ? { ...c, comision: { ...actual, fin: f.nuevoFin, oficio } } : c;
    case 'concluir':
      if (!actual) return c;
      return { ...c, estatus: actual.sentido === 'recibida' ? 'fin' : c.estatus, comision: { ...actual, conclusion: f.fecha } };
  }
}

export interface Cambio {
  readonly etiqueta: string;
  readonly antes: string;
  readonly despues: string;
}

/** Antes → después para la confirmación. */
export function cambiosComision(c: Colaborador, f: CapturaComision): Cambio[] {
  const n = aplicarComision(c, f);
  const actual = comisionEnCurso(c);
  const r: Cambio[] = [];
  const add = (etiqueta: string, antes: string, despues: string) => {
    if (antes !== despues) r.push({ etiqueta, antes: antes || '—', despues: despues || '—' });
  };
  const rango = (com: Comision | null) => (com ? `${fechaCorta(com.inicio)} → ${fechaCorta(com.fin)}` : '');
  if (f.modo === 'enviar') {
    add('Estatus', etiquetaEstatus(c), etiquetaEstatus(n));
    add('Vigencia', '', rango(n.comision));
    add('Oficio', '', f.oficio.trim());
  }
  if (f.modo === 'vigencia') {
    add('Vigencia', 'Sin registrar', rango(n.comision));
    add('Oficio', '', f.oficio.trim());
  }
  if (f.modo === 'prorrogar' && actual) {
    add('Término de la comisión', fechaCorta(actual.fin), fechaCorta(f.nuevoFin));
    add('Oficio', actual.oficio, f.oficio.trim());
  }
  if (f.modo === 'concluir' && actual) {
    add('Comisión', 'Activa', `Concluida el ${fechaCorta(f.fecha)}`);
    add('Estatus', etiquetaEstatus(c), actual.sentido === 'enviada' ? 'Activo · CGOFP' : `Comisión concluida · regresa a ${c.coordinacion}`);
  }
  return r;
}

/** Descripción del movimiento para la bitácora. */
export function detalleComision(c: Colaborador, f: CapturaComision): string {
  const actual = comisionEnCurso(c);
  const oficio = f.oficio.trim();
  switch (f.modo) {
    case 'enviar':
      return `Enviado a ${f.destino} del ${fechaCorta(f.inicio)} al ${fechaCorta(f.fin)} · ${oficio}`;
    case 'vigencia':
      return `Vigencia registrada · comisión de ${c.coordinacion} del ${fechaCorta(f.inicio)} al ${fechaCorta(f.fin)}`;
    case 'prorrogar':
      return `Prórroga de comisión ${actual?.sentido === 'enviada' ? `en ${actual.coordinacion}` : `de ${c.coordinacion}`} hasta el ${fechaCorta(f.nuevoFin)} · ${oficio}`;
    case 'concluir':
      return actual?.sentido === 'enviada'
        ? `Concluyó su comisión en ${actual.coordinacion} · regresa a su plaza el ${fechaCorta(f.fecha)}`
        : `Concluyó su comisión · regresa a ${c.coordinacion} el ${fechaCorta(f.fecha)}`;
  }
}

export const AVISO_COMISION: Readonly<Record<ModoComision, string>> = {
  enviar: 'Comisión registrada',
  vigencia: 'Vigencia registrada',
  prorrogar: 'Prórroga registrada',
  concluir: 'Comisión concluida',
};
