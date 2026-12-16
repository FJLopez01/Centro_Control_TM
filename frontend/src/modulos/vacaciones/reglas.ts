import type { Colaborador } from '../colaboradores/tipos';
import type { DiaInhabil, LicenciaMedica, PeriodoVacaciones } from './tipos';

/*
 * Reglas de vacaciones. Las fechas se manejan como ISO (AAAA-MM-DD) o como número de día
 * desde 1970-01-01 (UTC) para contar y comparar sin problemas de zona horaria.
 */

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const DIAS_SEMANA_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
/** Días hábiles de un periodo; dos periodos del mismo semestre se pueden unir (10). */
export const DIAS_PERIODO = 5;

const MS_DIA = 864e5;

export function dia(iso: string): number {
  const [a, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(a ?? 1970, (m ?? 1) - 1, d ?? 1) / MS_DIA);
}

export function iso(n: number): string {
  return new Date(n * MS_DIA).toISOString().slice(0, 10);
}

/** 0 = lunes … 6 = domingo. */
export function diaSemana(n: number): number {
  return (new Date(n * MS_DIA).getUTCDay() + 6) % 7;
}

export function sumarDias(fecha: string, n: number): string {
  return iso(dia(fecha) + n);
}

export function primeroDeMes(año: number, mes: number): string {
  return `${año}-${String(mes + 1).padStart(2, '0')}-01`;
}

export function diasDelMes(año: number, mes: number): number {
  return new Date(Date.UTC(año, mes + 1, 0)).getUTCDate();
}

// ---------- Formato ----------

export function fechaLarga(f: string): string {
  const [a, m, d] = f.split('-');
  return `${Number(d)} de ${MESES[Number(m) - 1]} de ${a}`;
}

export function fechaCorta(f: string): string {
  const [, m, d] = f.split('-');
  return `${Number(d)} ${MESES_CORTOS[Number(m) - 1]}`;
}

export function fechaMedia(f: string): string {
  return `${fechaCorta(f)} ${f.slice(0, 4)}`;
}

/** «14–18 dic 2026» o, en largo, «14 al 18 de diciembre de 2026». */
export function rango(a: string, b: string, largo = false): string {
  if (a === b) return largo ? fechaLarga(a) : fechaMedia(a);
  const [ya, ma, da] = a.split('-').map(Number) as [number, number, number];
  const [yb, mb, db] = b.split('-').map(Number) as [number, number, number];
  const M = largo ? MESES : MESES_CORTOS;
  const de = largo ? ' de ' : ' ';
  if (ya === yb && ma === mb) return `${da}${largo ? ' al ' : '–'}${db}${de}${M[ma - 1]}${de}${ya}`;
  if (ya === yb) return `${da}${de}${M[ma - 1]}${largo ? ' al ' : ' – '}${db}${de}${M[mb - 1]}${de}${ya}`;
  return largo ? `${fechaLarga(a)} al ${fechaLarga(b)}` : `${fechaMedia(a)} – ${fechaMedia(b)}`;
}

// ---------- Días inhábiles y días hábiles ----------

export type MapaInhabiles = ReadonlyMap<string, DiaInhabil>;

/** Solo cuentan los días activos del catálogo. */
export function mapaInhabiles(lista: readonly DiaInhabil[]): MapaInhabiles {
  return new Map(lista.filter((h) => h.activo).map((h) => [h.fecha, h]));
}

const laborable = (n: number, m: MapaInhabiles) => diaSemana(n) < 5 && !m.has(iso(n));

/** Días hábiles entre dos fechas, ambas incluidas. */
export function habiles(a: string, b: string, m: MapaInhabiles): number {
  let n = 0;
  for (let i = dia(a), y = dia(b); i <= y; i++) if (laborable(i, m)) n++;
  return n;
}

/** Fechas reales de un periodo: empieza en el primer día hábil y termina al juntar sus días hábiles. */
export function tramo(inicio: string, dias: number, m: MapaInhabiles): readonly [string, string] {
  let x = dia(inicio);
  while (!laborable(x, m)) x++;
  let y = x;
  for (let c = 1; c < dias; ) if (laborable(++y, m)) c++;
  return [iso(x), iso(y)];
}

/** Días inhábiles que caen entre semana dentro del rango: alargan el periodo sin descontarse. */
export function inhabilesEn(a: string, b: string, m: MapaInhabiles): DiaInhabil[] {
  const out: DiaInhabil[] = [];
  for (let i = dia(a), y = dia(b); i <= y; i++) {
    const h = m.get(iso(i));
    if (h) out.push(h);
  }
  return out;
}

/** Domingo de Pascua (algoritmo de Meeus para el calendario gregoriano). */
function pascua(año: number): string {
  const a = año % 19, b = Math.floor(año / 100), c = año % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), día = ((h + l - 7 * m + 114) % 31) + 1;
  return `${año}-${String(mes).padStart(2, '0')}-${String(día).padStart(2, '0')}`;
}

/** n-ésimo lunes del mes (n = 1, 2, 3…). */
function lunes(año: number, mes: number, n: number): string {
  const p = dia(primeroDeMes(año, mes));
  return iso(p + ((7 - diaSemana(p)) % 7) + 7 * (n - 1));
}

/**
 * Catálogo base de un año: descansos obligatorios del art. 74 de la LFT y los días que la
 * CGOFP declara inhábiles por acuerdo interno. Configuración permitirá ajustarlo.
 * shortcut: omite el 1 de octubre de cada seis años (transmisión del Poder Ejecutivo, fr. VII); agregarlo al llegar 2030.
 */
export function inhabilesBase(año: number): DiaInhabil[] {
  const lft = (fecha: string, nombre: string, fr: string): DiaInhabil => ({ fecha, nombre, tipo: 'lft', base: `Art. 74 fr. ${fr} LFT`, activo: true });
  const emp = (fecha: string, nombre: string): DiaInhabil => ({ fecha, nombre, tipo: 'emp', base: 'Acuerdo interno', activo: true });
  const p = pascua(año);
  return [
    lft(`${año}-01-01`, 'Año Nuevo', 'I'),
    lft(lunes(año, 1, 1), 'Día de la Constitución', 'II'),
    lft(lunes(año, 2, 3), 'Natalicio de Benito Juárez', 'III'),
    emp(sumarDias(p, -3), 'Jueves Santo'),
    emp(sumarDias(p, -2), 'Viernes Santo'),
    lft(`${año}-05-01`, 'Día del Trabajo', 'IV'),
    lft(`${año}-09-16`, 'Día de la Independencia', 'V'),
    lft(lunes(año, 10, 3), 'Día de la Revolución', 'VI'),
    emp(`${año}-12-24`, 'Nochebuena'),
    lft(`${año}-12-25`, 'Navidad', 'VIII'),
    emp(`${año}-12-31`, 'Fin de año'),
  ];
}

// ---------- Semestres y derecho ----------

/** Clave «AAAA-1» (enero a junio: Periodos 1 y 2) o «AAAA-2» (julio a diciembre: Periodos 3 y 4). */
export function semestre(f: string): string {
  return `${f.slice(0, 4)}-${Number(f.slice(5, 7)) <= 6 ? 1 : 2}`;
}

export function inicioSemestre(k: string): string {
  return k.slice(0, 4) + (k.endsWith('1') ? '-01-01' : '-07-01');
}

export function finSemestre(k: string): string {
  return k.slice(0, 4) + (k.endsWith('1') ? '-06-30' : '-12-31');
}

export function etiquetaSemestre(k: string): string {
  return `Semestre ${k.slice(5)} · ${k.slice(0, 4)}`;
}

/** Fecha en que se cumplen seis meses de antigüedad (si el día no existe, el último del mes). */
export function seisMeses(ingreso: string): string {
  let [a, m, d] = ingreso.split('-').map(Number) as [number, number, number];
  m += 6;
  if (m > 12) {
    m -= 12;
    a++;
  }
  const tope = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${a}-${String(m).padStart(2, '0')}-${String(Math.min(d, tope)).padStart(2, '0')}`;
}

/** Diez días en el semestre si los seis meses se cumplen a más tardar al cierre del semestre. */
export function derecho(ingreso: string, k: string): number {
  return seisMeses(ingreso) <= finSemestre(k) ? 2 * DIAS_PERIODO : 0;
}

// ---------- Programa derivado ----------

/** Plantilla que programa vacaciones: activos y comisionados recibidos que laboran en la CGOFP. */
export function plantillaVacaciones(lista: readonly Colaborador[]): Colaborador[] {
  return lista.filter((c) => c.estatus === 'act' || c.estatus === 'com');
}


/** Periodo con sus fechas reales y su lugar en el semestre. */
export interface PeriodoCalculado {
  readonly id: string;
  readonly colaborador: string;
  readonly inicio: string;
  readonly fin: string;
  /** Días hábiles (efectivos). */
  readonly dias: number;
  readonly a: number;
  readonly b: number;
  readonly semestre: string;
  /** «Periodo 3» o «Periodos 3 y 4». */
  readonly ranura: string;
  readonly solicitud: string;
  readonly licencia: LicenciaMedica | null;
}

export function calcularPeriodos(
  periodos: readonly PeriodoVacaciones[],
  m: MapaInhabiles,
  licencias: readonly LicenciaMedica[],
): PeriodoCalculado[] {
  const base = periodos.map((p) => {
    const [inicio, fin] = tramo(p.inicio, p.dias, m);
    const a = dia(inicio), b = dia(fin);
    const licencia = licencias.find((l) => l.colaborador === p.colaborador && dia(l.inicio) <= b && dia(l.fin) >= a) ?? null;
    return { id: p.id, colaborador: p.colaborador, inicio, fin, dias: p.dias, a, b, semestre: semestre(inicio), solicitud: p.solicitud, licencia };
  });
  // Numeración: el semestre 1 tiene los Periodos 1 y 2; el semestre 2, los Periodos 3 y 4, en orden de fecha.
  const siguiente = new Map<string, number>();
  return [...base]
    .sort((x, y) => x.a - y.a)
    .map((p) => {
      const clave = `${p.colaborador}|${p.semestre}`;
      const n = siguiente.get(clave) ?? (p.semestre.endsWith('1') ? 1 : 3);
      siguiente.set(clave, n + Math.max(1, Math.round(p.dias / DIAS_PERIODO)));
      return { ...p, ranura: p.dias >= 2 * DIAS_PERIODO ? `Periodos ${n} y ${n + 1}` : `Periodo ${n}` };
    });
}

export interface Saldo {
  readonly derecho: number;
  /** Días hábiles programados; los que coinciden con licencia médica no descuentan. */
  readonly ocupados: number;
  readonly disponibles: number;
  /** El semestre ya terminó: lo no programado se perdió (no es acumulable). */
  readonly cerrado: boolean;
}

export function saldo(ingreso: string, k: string, propios: readonly PeriodoCalculado[], hoy: string): Saldo {
  const der = derecho(ingreso, k);
  const ocupados = propios.filter((p) => p.semestre === k && !p.licencia).reduce((n, p) => n + p.dias, 0);
  return { derecho: der, ocupados, disponibles: der - ocupados, cerrado: finSemestre(k) < hoy };
}
