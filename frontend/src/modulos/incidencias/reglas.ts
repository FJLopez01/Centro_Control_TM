import { normalizar, nombreCompleto } from "../colaboradores/reglas";
import type { Colaborador } from "../colaboradores/tipos";
import {
  dia,
  diaSemana,
  fechaLarga,
  iso,
  MESES,
  rango,
  type MapaInhabiles,
  type PeriodoCalculado,
} from "../vacaciones/reglas";
import type { Incidencia } from "./tipos";

export interface Cruce {
  readonly periodo: PeriodoCalculado;
  /** Días hábiles de la licencia que caen dentro del periodo. */
  readonly dias: string[];
}

/** Regla Licencia médica × Vacaciones: días hábiles en que una licencia cae sobre periodos programados. */
export function cruces(
  colaborador: string,
  a: string,
  b: string,
  periodos: readonly PeriodoCalculado[],
  m: MapaInhabiles,
): Cruce[] {
  if (!colaborador || !a || !b || b < a) return [];
  return periodos.flatMap((p) => {
    if (p.colaborador !== colaborador || p.fin < a || p.inicio > b) return [];
    const dias: string[] = [];
    for (
      let i = dia(a > p.inicio ? a : p.inicio), y = dia(b < p.fin ? b : p.fin);
      i <= y;
      i++
    )
      if (diaSemana(i) < 5 && !m.has(iso(i))) dias.push(iso(i));
    return dias.length ? [{ periodo: p, dias }] : [];
  });
}

/** «3, 4 y 7 de diciembre; 2 de enero». */
export function listaDias(dias: readonly string[]): string {
  const grupos: { m: string; d: number[] }[] = [];
  for (const f of dias) {
    const m = f.slice(0, 7);
    const g = grupos.at(-1);
    if (g?.m === m) g.d.push(Number(f.slice(8)));
    else grupos.push({ m, d: [Number(f.slice(8))] });
  }
  const unir = (a: number[]) =>
    a.length === 1
      ? String(a[0])
      : `${a.slice(0, -1).join(", ")} y ${a.at(-1)}`;
  return grupos
    .map((g) => `${unir(g.d)} de ${MESES[Number(g.m.slice(5)) - 1]}`)
    .join("; ");
}

export const diasNaturales = (a: string, b: string) => dia(b) - dia(a) + 1;

/** Fecha o periodo corto de un registro: «4 dic 2026» o «3–9 dic 2026». */
export const cuando = (r: Incidencia) => rango(r.inicio, r.fin);

export const tamaño = (kb: number) =>
  kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;

export const paginasPdf = (n: number) => `${n} ${n === 1 ? "pág." : "págs."}`;

export function coincide(
  r: Incidencia,
  p: Colaborador | undefined,
  busqueda: string,
): boolean {
  const q = normalizar(busqueda.trim());
  if (!q) return true;
  const texto = normalizar(
    `${p ? `${nombreCompleto(p)} ${p.numero}` : ""} ${r.folio}`,
  );
  return q.split(/\s+/).every((w) => texto.includes(w));
}

/** Texto del cuerpo del documento, según el tipo. */
export function cuerpo(
  r: Incidencia,
  p: Colaborador,
  direccion: string,
): string {
  const n = nombreCompleto(p);
  const largo =
    r.inicio === r.fin
      ? `el ${fechaLarga(r.inicio)}`
      : `del ${rango(r.inicio, r.fin, true)}`;
  switch (r.tipo) {
    case "avi":
      return `Por medio del presente se notifica la incidencia «${r.subtipo}» del ${fechaLarga(r.inicio)}, a nombre de ${n}, ${p.genero === "F" ? "adscrita" : "adscrito"} a la ${direccion}, sede ${p.sede}. ${r.observaciones}`;
    case "ofc":
      return `Se comisiona a ${n}, N.º ${p.numero}, a ${r.texto} ${largo}, en la modalidad de ${r.subtipo.toLowerCase()}. Objeto: ${r.observaciones}`;
    case "lor":
      return `Se autoriza a ${n}, N.º ${p.numero}, licencia ordinaria ${r.subtipo.toLowerCase()} ${largo}. Motivo: ${r.observaciones}`;
    case "lmd":
      return `Se recibe constancia de incapacidad expedida por ${r.subtipo} a favor de ${n}, N.º ${p.numero}, por ${diasNaturales(r.inicio, r.fin)} días naturales, ${largo}. ${r.observaciones}`;
    case "amo":
      return `Se amonesta por escrito a ${n}, N.º ${p.numero}, por «${r.subtipo.toLowerCase()}» registrada el ${fechaLarga(r.inicio)}. ${r.observaciones}`;
    case "act":
      return `En ${p.sede}, el ${fechaLarga(r.inicio)}, se levanta la presente acta administrativa a ${n}, N.º ${p.numero}, por «${r.subtipo.toLowerCase()}». Testigos de asistencia: ${r.texto}. ${r.observaciones}`;
  }
}

export interface DiaFranja {
  readonly fecha: string;
  /** lic, vac, x (cruce hábil), xw (cruce inhábil) o vacío; «we» se agrega si no es hábil. */
  readonly clase: string;
  readonly habil: boolean;
}

/** Días alrededor de una licencia (a–b) y un periodo (va–vb), con un día de margen; si pasa de 5 semanas se centra en el periodo. */
export function franja(
  a: string,
  b: string,
  va: string,
  vb: string,
  m: MapaInhabiles,
): DiaFranja[] {
  let x = dia(a < va ? a : va) - 1;
  let y = dia(b > vb ? b : vb) + 1;
  if (y - x > 34) {
    x = Math.max(x, dia(va) - 6);
    y = Math.min(y, dia(vb) + 6);
  }
  const out: DiaFranja[] = [];
  for (let i = x; i <= y; i++) {
    const f = iso(i);
    const habil = diaSemana(i) < 5 && !m.has(f);
    const l = f >= a && f <= b;
    const v = f >= va && f <= vb;
    out.push({
      fecha: f,
      habil,
      clase:
        `${l && v ? (habil ? "x" : "xw") : l ? "lic" : v ? "vac" : ""}${habil ? "" : " we"}`.trim(),
    });
  }
  return out;
}

/** Texto del aviso que recibe el colaborador. */
export function mensajeAviso(
  nombre: string,
  folio: string,
  licencia: readonly [string, string],
  periodo: readonly [string, string],
  dias: readonly string[],
): string {
  const n = dias.length;
  return `Hola, ${nombre}. Registramos tu licencia médica ${folio} del ${rango(licencia[0], licencia[1], true)}. ${n} ${n === 1 ? "día hábil" : "días hábiles"} (${listaDias(dias)}) ${n === 1 ? "coincide" : "coinciden"} con tus vacaciones programadas del ${rango(periodo[0], periodo[1], true)}. Esos días no se descuentan de tu saldo y el periodo queda como «Reprogramación por licencia médica». Para elegir las nuevas fechas, entrega tu solicitud de cambio al Enlace Administrativo (por escrito, por correo institucional o en ventanilla); adjuntamos el PDF de tu licencia como soporte.`;
}
