import { nombreCompleto, normalizar } from "../colaboradores/reglas";
import type { Colaborador } from "../colaboradores/tipos";
import { enProceso } from "./reglasCalendario";
import {
  DIAS_PERIODO,
  dia,
  fechaCorta,
  finSemestre,
  saldo,
  seisMeses,
  semestre,
  type PeriodoCalculado,
  type Saldo,
} from "./reglas";
import type { SolicitudCambio } from "./tipos";

/** on = de vacaciones hoy · pend = cambio en proceso · sin = sin saldo en el semestre actual · ok = con saldo. */
export type EstadoVacacionista = "on" | "pend" | "sin" | "ok";

export const ESTADOS_VACACIONISTA: readonly (readonly [
  EstadoVacacionista | "",
  string,
])[] = [
  ["", "Todos"],
  ["on", "De vacaciones"],
  ["pend", "Solicitud pendiente"],
  ["sin", "Sin saldo"],
  ["ok", "Con saldo"],
];

export function etiquetaEstado(
  e: EstadoVacacionista,
  sinDerechoAun: boolean,
): string {
  if (e === "sin" && sinDerechoAun) return "Sin derecho aún";
  return {
    on: "De vacaciones",
    pend: "Solicitud pendiente",
    sin: "Sin saldo",
    ok: "Con saldo",
  }[e];
}

export interface SaldoSemestre extends Saldo {
  readonly clave: string;
  readonly periodos: readonly PeriodoCalculado[];
  /** Días que vencieron sin usarse (semestre cerrado). */
  readonly perdidos: number;
  /** Fecha en que cumple seis meses. */
  readonly seisMeses: string;
}

export interface FilaVacacionista {
  readonly persona: Colaborador;
  readonly s1: SaldoSemestre;
  readonly s2: SaldoSemestre;
  readonly ocupados: number;
  readonly derecho: number;
  readonly proximo: PeriodoCalculado | null;
  readonly estado: EstadoVacacionista;
  /** Aún no cumple seis meses al cierre del semestre actual. */
  readonly sinDerechoAun: boolean;
  readonly antiguedad: number;
  readonly solicitudes: readonly SolicitudCambio[];
}

/** Meses completos de antigüedad a una fecha. */
export function mesesAntiguedad(ingreso: string, f: string): number {
  const [a1, m1, d1] = ingreso.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const [a2, m2, d2] = f.split("-").map(Number) as [number, number, number];
  return Math.max(0, (a2 - a1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
}

export function textoAntiguedad(meses: number): string {
  const años = Math.floor(meses / 12);
  if (años) return `${años} ${años === 1 ? "año" : "años"}`;
  return `${meses} ${meses === 1 ? "mes" : "meses"}`;
}

function saldoSemestre(
  c: Colaborador,
  k: string,
  propios: readonly PeriodoCalculado[],
  hoy: string,
): SaldoSemestre {
  const s = saldo(c.fechaIngreso, k, propios, hoy);
  return {
    ...s,
    clave: k,
    periodos: propios.filter((p) => p.semestre === k),
    perdidos: s.cerrado ? Math.max(0, s.disponibles) : 0,
    seisMeses: seisMeses(c.fechaIngreso),
  };
}

export function filasVacacionista(
  plantilla: readonly Colaborador[],
  periodos: readonly PeriodoCalculado[],
  solicitudes: readonly SolicitudCambio[],
  año: number,
  hoy: string,
): FilaVacacionista[] {
  const T = dia(hoy),
    actual = semestre(hoy);
  const propios = new Map<string, PeriodoCalculado[]>();
  for (const p of periodos)
    propios.set(p.colaborador, [...(propios.get(p.colaborador) ?? []), p]);
  return plantilla.map((c) => {
    const mios = propios.get(c.id) ?? [];
    const s1 = saldoSemestre(c, `${año}-1`, mios, hoy),
      s2 = saldoSemestre(c, `${año}-2`, mios, hoy);
    const hoyActual = saldo(c.fechaIngreso, actual, mios, hoy);
    const suyas = solicitudes.filter((s) => s.colaborador === c.id);
    const estado: EstadoVacacionista = mios.some((p) => p.a <= T && p.b >= T)
      ? "on"
      : suyas.some(enProceso)
        ? "pend"
        : hoyActual.disponibles <= 0
          ? "sin"
          : "ok";
    return {
      persona: c,
      s1,
      s2,
      ocupados: s1.ocupados + s2.ocupados,
      derecho: s1.derecho + s2.derecho,
      proximo: mios.filter((p) => p.a > T).sort((x, y) => x.a - y.a)[0] ?? null,
      estado,
      sinDerechoAun: !hoyActual.derecho,
      antiguedad: mesesAntiguedad(c.fechaIngreso, hoy),
      solicitudes: suyas,
    };
  });
}

/** Dos bloques por semestre (un periodo cada uno), con el estado de cada uno, y la nota de la celda. */
export function celdaSemestre(s: SaldoSemestre, hoy: string) {
  const actual = semestre(hoy) === s.clave;
  const bloques: { clase: string; titulo: string }[] = [];
  for (const p of s.periodos) {
    for (
      let i = 0;
      i < Math.max(1, Math.round(p.dias / DIAS_PERIODO)) && bloques.length < 2;
      i++
    )
      bloques.push({
        clase: p.licencia ? "lic" : "on",
        titulo: `${p.ranura}${p.licencia ? " · reprogramar por licencia" : ""}`,
      });
  }
  while (bloques.length < 2)
    bloques.push(
      !s.derecho
        ? { clase: "nod", titulo: "Sin derecho" }
        : s.cerrado
          ? { clase: "lost", titulo: "Periodo no usado · venció" }
          : { clase: "free", titulo: "Periodo libre" },
    );
  const nota = !s.derecho
    ? s.seisMeses > finSemestre(s.clave)
      ? "Sin derecho aún"
      : ""
    : s.cerrado
      ? s.perdidos
        ? `${s.perdidos} vencidos`
        : "Cerrado"
      : actual
        ? s.disponibles > 0
          ? `Vence ${fechaCorta(finSemestre(s.clave))}`
          : "Completo"
        : s.periodos.some((p) => p.licencia)
          ? "Reprogramar"
          : "";
  const clase = [
    s.cerrado && "closed",
    actual && "cur",
    !s.derecho && "nod",
    s.perdidos && "lost",
    actual && s.disponibles > 0 && "due",
  ]
    .filter(Boolean)
    .join(" ");
  return { bloques, nota, clase };
}

export interface FiltrosVacacionista {
  readonly busqueda: string;
  readonly direccion: string;
  readonly denominacion: string;
  readonly estado: string;
}

export type CampoFiltro = "direccion" | "denominacion" | "estado";

/** Cumple los filtros; `omitir` permite contar las opciones de una faceta sin aplicarla. */
export function coincide(
  f: FilaVacacionista,
  filtros: FiltrosVacacionista,
  omitir?: CampoFiltro,
): boolean {
  const c = f.persona;
  if (
    omitir !== "direccion" &&
    filtros.direccion &&
    c.direccion !== filtros.direccion
  )
    return false;
  if (
    omitir !== "denominacion" &&
    filtros.denominacion &&
    c.denominacion !== filtros.denominacion
  )
    return false;
  if (omitir !== "estado" && filtros.estado && f.estado !== filtros.estado)
    return false;
  const q = normalizar(filtros.busqueda.trim());
  if (!q) return true;
  const texto = normalizar(`${nombreCompleto(c)} ${c.numero}`);
  return q.split(/\s+/).every((w) => texto.includes(w));
}

export type Orden =
  | "num"
  | "nombre"
  | "dir"
  | "den"
  | "ant"
  | "s1"
  | "s2"
  | "ocu"
  | "prox"
  | "est";

export const COLUMNAS: readonly (readonly [Orden, string])[] = [
  ["num", "N.º"],
  ["nombre", "Nombre completo"],
  ["dir", "Dirección"],
  ["den", "Denominación"],
  ["ant", "Años de antigüedad"],
  ["s1", "Semestre 1 · ene–jun"],
  ["s2", "Semestre 2 · jul–dic"],
  ["ocu", "Ocupados"],
  ["prox", "Próximas vacaciones"],
  ["est", "Estado"],
];

/** Las columnas numéricas empiezan de mayor a menor. */
export const ORDEN_DESCENDENTE: readonly Orden[] = ["ant", "s1", "s2", "ocu"];

const clave: Record<Orden, (f: FilaVacacionista) => string | number> = {
  num: (f) => Number(f.persona.numero),
  nombre: (f) =>
    normalizar(
      `${f.persona.apellidoPaterno} ${f.persona.apellidoMaterno} ${f.persona.nombre}`,
    ),
  dir: (f) => `${f.persona.direccion} ${normalizar(f.persona.apellidoPaterno)}`,
  den: (f) => f.persona.denominacion,
  ant: (f) => f.antiguedad,
  s1: (f) => (f.s1.derecho ? f.s1.disponibles : -1),
  s2: (f) => (f.s2.derecho ? f.s2.disponibles : -1),
  ocu: (f) => f.ocupados,
  prox: (f) => f.proximo?.a ?? Number.MAX_SAFE_INTEGER,
  est: (f) => f.estado,
};

export function ordenar(
  filas: readonly FilaVacacionista[],
  orden: Orden,
  asc: boolean,
): FilaVacacionista[] {
  const k = clave[orden];
  return [...filas].sort((x, y) => {
    const a = k(x),
      b = k(y);
    return (a < b ? -1 : a > b ? 1 : 0) * (asc ? 1 : -1);
  });
}
