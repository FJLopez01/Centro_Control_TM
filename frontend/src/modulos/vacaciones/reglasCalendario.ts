import type { Colaborador } from '../colaboradores/tipos';
import {
  MESES,
  dia,
  diaSemana,
  diasDelMes,
  habiles,
  iso,
  primeroDeMes,
  rango,
  saldo,
  semestre,
  type MapaInhabiles,
  type PeriodoCalculado,
} from './reglas';
import type { SolicitudCambio } from './tipos';

export type Vista = 'semana' | 'mes' | 'anio';
export const VISTAS: readonly (readonly [Vista, string])[] = [
  ['semana', 'Semana'],
  ['mes', 'Mes'],
  ['anio', 'Año'],
];

/** apr = programado · fir = modificado por un cambio firmado · pend = cambio en proceso (nuevas fechas). */
export type EstadoEvento = 'apr' | 'fir' | 'pend';

/** Lo que se pinta en el calendario: un periodo programado o las nuevas fechas de una solicitud en proceso. */
export interface Evento {
  readonly id: string;
  readonly persona: Colaborador;
  readonly inicio: string;
  readonly fin: string;
  readonly a: number;
  readonly b: number;
  readonly dias: number;
  readonly semestre: string;
  readonly estado: EstadoEvento;
  readonly periodo: PeriodoCalculado | null;
  readonly solicitud: SolicitudCambio | null;
}

export interface Filtros {
  readonly direccion: string;
  readonly denominacion: string;
  readonly pendientes: boolean;
}

export const enProceso = (s: SolicitudCambio) => s.estado === 'pend' || s.estado === 'apr';

/** Rango visible y título de la vista. La semana y el mes empiezan en lunes. */
export function ventana(vista: Vista, fecha: string): { a: number; b: number; titulo: string } {
  const n = dia(fecha), año = Number(fecha.slice(0, 4)), mes = Number(fecha.slice(5, 7)) - 1;
  if (vista === 'semana') {
    const a = n - diaSemana(n);
    return { a, b: a + 6, titulo: `Semana del ${rango(iso(a), iso(a + 6))}` };
  }
  if (vista === 'mes') {
    const p = dia(primeroDeMes(año, mes)), lead = diaSemana(p);
    const nombre = MESES[mes] ?? '';
    return { a: p - lead, b: p - lead + Math.ceil((lead + diasDelMes(año, mes)) / 7) * 7 - 1, titulo: `${nombre[0]?.toUpperCase()}${nombre.slice(1)} ${año}` };
  }
  return { a: dia(`${año}-01-01`), b: dia(`${año}-12-31`), titulo: `Año ${año}` };
}

/** Fecha de referencia una semana, un mes o un año antes (paso -1) o después (paso 1). */
export function desplazar(vista: Vista, fecha: string, paso: 1 | -1): string {
  if (vista === 'semana') return iso(dia(fecha) + 7 * paso);
  const año = Number(fecha.slice(0, 4));
  if (vista === 'anio') return `${año + paso}-01-01`;
  const m = Number(fecha.slice(5, 7)) - 1 + paso;
  return primeroDeMes(año + Math.floor(m / 12), ((m % 12) + 12) % 12);
}

export function construirEventos(
  periodos: readonly PeriodoCalculado[],
  solicitudes: readonly SolicitudCambio[],
  personas: ReadonlyMap<string, Colaborador>,
  m: MapaInhabiles,
): Evento[] {
  const out: Evento[] = [];
  for (const p of periodos) {
    const persona = personas.get(p.colaborador);
    if (persona) out.push({ id: p.id, persona, inicio: p.inicio, fin: p.fin, a: p.a, b: p.b, dias: p.dias, semestre: p.semestre, estado: p.solicitud ? 'fir' : 'apr', periodo: p, solicitud: null });
  }
  for (const s of solicitudes.filter(enProceso)) {
    const persona = personas.get(s.colaborador);
    if (persona) out.push({ id: `q${s.id}`, persona, inicio: s.inicio, fin: s.fin, a: dia(s.inicio), b: dia(s.fin), dias: habiles(s.inicio, s.fin, m), semestre: semestre(s.inicio), estado: 'pend', periodo: null, solicitud: s });
  }
  return out;
}

export function visibles(eventos: readonly Evento[], a: number, b: number, f: Filtros): Evento[] {
  return eventos.filter(
    (e) =>
      e.a <= b &&
      e.b >= a &&
      (f.pendientes || e.estado !== 'pend') &&
      (!f.direccion || e.persona.direccion === f.direccion) &&
      (!f.denominacion || e.persona.denominacion === f.denominacion),
  );
}

/** Quién está fuera cada día de la ventana. */
export function porDia(eventos: readonly Evento[], a: number, b: number): Map<number, Evento[]> {
  const mapa = new Map<number, Evento[]>();
  for (const e of eventos) for (let i = Math.max(e.a, a); i <= Math.min(e.b, b); i++) mapa.set(i, [...(mapa.get(i) ?? []), e]);
  return mapa;
}

export interface Indicadores {
  readonly fueraHoy: readonly Evento[];
  readonly conDirector: number;
  readonly porFirmar: number;
  readonly reprogramar: readonly Evento[];
  readonly porVencer: number;
  readonly semestreActual: string;
}

export function indicadores(
  eventos: readonly Evento[],
  plantilla: readonly Colaborador[],
  periodos: readonly PeriodoCalculado[],
  hoy: string,
): Indicadores {
  const T = dia(hoy), k = semestre(hoy);
  const programados = eventos.filter((e) => e.estado !== 'pend');
  const propios = new Map<string, PeriodoCalculado[]>();
  for (const p of periodos) propios.set(p.colaborador, [...(propios.get(p.colaborador) ?? []), p]);
  const pendientes = eventos.filter((e) => e.estado === 'pend');
  return {
    fueraHoy: programados.filter((e) => e.a <= T && e.b >= T),
    conDirector: pendientes.filter((e) => e.solicitud?.estado === 'pend').length,
    porFirmar: pendientes.filter((e) => e.solicitud?.estado === 'apr').length,
    reprogramar: programados.filter((e) => e.periodo?.licencia && e.b >= T).sort((x, y) => x.a - y.a),
    porVencer: plantilla.reduce((n, c) => n + Math.max(0, saldo(c.fechaIngreso, k, propios.get(c.id) ?? [], hoy).disponibles), 0),
    semestreActual: k,
  };
}
