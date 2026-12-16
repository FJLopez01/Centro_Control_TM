import { nombreCompleto, normalizar } from "../colaboradores/reglas";
import type { Colaborador } from "../colaboradores/tipos";
import {
  dia,
  etiquetaSemestre,
  fechaMedia,
  habiles,
  inhabilesEn,
  rango,
  saldo,
  seisMeses,
  semestre,
  type MapaInhabiles,
  type PeriodoCalculado,
} from "./reglas";
import type { LicenciaMedica } from "./tipos";

// ---------- Lectura ----------

/** Renglones de un CSV (coma o punto y coma, comillas dobles); omite el encabezado si la primera celda no es un número. */
export function leerCsv(texto: string): string[][] {
  const lineas = texto
    .replace(/^﻿/, "")
    .replace(/\r/g, "")
    .split("\n")
    .filter((l) => l.trim());
  if (!lineas.length) return [];
  const primera = lineas[0] ?? "";
  const sep =
    (primera.match(/;/g) ?? []).length > (primera.match(/,/g) ?? []).length
      ? ";"
      : ",";
  const filas = lineas.map((l) => {
    const out: string[] = [];
    let actual = "",
      comillas = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (c === '"') {
        if (comillas && l[i + 1] === '"') {
          actual += '"';
          i++;
        } else comillas = !comillas;
      } else if (c === sep && !comillas) {
        out.push(actual.trim());
        actual = "";
      } else actual += c;
    }
    out.push(actual.trim());
    return out;
  });
  return sinEncabezado(filas);
}

export function sinEncabezado(filas: string[][]): string[][] {
  const datos = filas.filter((f) => f.some((c) => c.trim()));
  return datos.length && Number.isNaN(Number(datos[0]?.[0]))
    ? datos.slice(1)
    : datos;
}

function fechaValida(a: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(a, m - 1, d));
  return t.getUTCFullYear() === a &&
    t.getUTCMonth() === m - 1 &&
    t.getUTCDate() === d
    ? t.toISOString().slice(0, 10)
    : null;
}

function aIso(v: string): string | null {
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return fechaValida(Number(m[1]), Number(m[2]), Number(m[3]));
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? fechaValida(Number(m[3]), Number(m[2]), Number(m[1])) : null;
}

const MESES3 = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];
const mes = (w = "") =>
  MESES3.indexOf(w.slice(0, 3) === "set" ? "sep" : w.slice(0, 3)) + 1;

export type Rango =
  | { readonly inicio: string; readonly fin: string }
  | { readonly error: string }
  | null;

/** «08/02/2027 al 12/02/2027», «2027-02-08 al 2027-02-12», «8 al 12 feb 2027» o «15 de febrero al 19 de febrero de 2027». Vacío = null. */
export function leerRango(valor: string): Rango {
  const t = normalizar(valor).replace(/\s+/g, " ").trim();
  if (!t || /^(-|—|–|n\/?a|sin|ninguno)$/.test(t)) return null;
  const fechas = t.match(/\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}\/\d{4}/g);
  if (fechas?.length === 2) {
    const a = aIso(fechas[0]!),
      b = aIso(fechas[1]!);
    return a && b
      ? { inicio: a, fin: b }
      : { error: `Fecha inexistente: ${a ? fechas[1] : fechas[0]}` };
  }
  if (fechas?.length === 1)
    return { error: "Solo trae una fecha; escribe inicio y fin" };
  const u = t
    .replace(/\bdel?\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const m = u.match(
    /^(\d{1,2})(?: ([a-z]+))?(?: (\d{4}))? ?(?:al|a|-|–|—) ?(\d{1,2}) ([a-z]+) (\d{4})$/,
  );
  if (m) {
    const mb = mes(m[5]),
      ma = m[2] ? mes(m[2]) : mb;
    if (mb > 0 && ma > 0) {
      const a = fechaValida(
          m[3] ? Number(m[3]) : Number(m[6]),
          ma,
          Number(m[1]),
        ),
        b = fechaValida(Number(m[6]), mb, Number(m[4]));
      return a && b
        ? { inicio: a, fin: b }
        : { error: `Fecha inexistente en «${valor.trim()}»` };
    }
  }
  return { error: `No se reconoce el rango «${valor.trim()}»` };
}

// ---------- Validación ----------

export type EstadoCelda = "vacia" | "ok" | "warn" | "err" | "unida";
export type Nivel = "ok" | "warn" | "err";

export interface Celda {
  readonly n: number;
  readonly crudo: string;
  estado: EstadoCelda;
  inicio?: string;
  fin?: string;
  dias?: number;
  /** Une los dos periodos del semestre (10 días). */
  une?: boolean;
}

export interface Mensaje {
  readonly tipo: "err" | "warn" | "info";
  readonly texto: string;
}

export interface Bloque {
  readonly inicio: string;
  readonly fin: string;
  readonly dias: number;
  readonly etiqueta: string;
}

export interface FilaCarga {
  readonly fila: number;
  readonly numero: string;
  readonly nombre: string;
  readonly persona: Colaborador | undefined;
  readonly celdas: readonly Celda[];
  readonly mensajes: readonly Mensaje[];
  readonly nivel: Nivel;
  /** Periodos que se importarían. */
  readonly bloques: readonly Bloque[];
}

export interface ContextoCarga {
  readonly plantilla: readonly Colaborador[];
  readonly periodos: readonly PeriodoCalculado[];
  readonly licencias: readonly LicenciaMedica[];
  readonly inhabiles: MapaInhabiles;
}

/** Revisa cada renglón (N.º, Nombre, Periodo 1–4): directorio, formato, semestre, 5/10 días, empalmes, licencias y saldo. */
export function validarCarga(
  filas: readonly (readonly string[])[],
  x: ContextoCarga,
  hoy: string,
): FilaCarga[] {
  const porNumero = new Map(x.plantilla.map((c) => [c.numero, c]));
  const vistos = new Map<string, number>();
  return filas.map((c, i) => {
    const fila = i + 1,
      numero = (c[0] ?? "").trim(),
      nombre = (c[1] ?? "").trim();
    const mensajes: Mensaje[] = [];
    let nivel = "ok" as Nivel;
    const err = (texto: string) => (
      mensajes.push({ tipo: "err", texto }),
      (nivel = "err")
    );
    const warn = (texto: string) => (
      mensajes.push({ tipo: "warn", texto }),
      nivel === "ok" && (nivel = "warn")
    );
    const info = (texto: string) => mensajes.push({ tipo: "info", texto });

    const p = porNumero.get(numero);
    if (!p) err(`N.º ${numero || "vacío"} no existe en el directorio vigente`);
    else {
      const previa = vistos.get(numero);
      if (previa)
        err(
          `N.º repetido: ya viene en la fila ${previa}; une sus periodos en un solo renglón`,
        );
      else vistos.set(numero, fila);
      const delDirectorio = normalizar(nombreCompleto(p)).split(/\s+/);
      if (
        nombre &&
        normalizar(nombre)
          .split(/[\s,]+/)
          .filter(Boolean)
          .some((w) => !delDirectorio.includes(w))
      )
        warn(
          `El nombre del archivo («${nombre}») no coincide con el directorio: ${nombreCompleto(p)}`,
        );
    }

    const celdas: Celda[] = [2, 3, 4, 5].map((k, j) => {
      const crudo = (c[k] ?? "").trim(),
        r = leerRango(crudo),
        o: Celda = { n: j + 1, crudo, estado: "vacia" };
      if (!r) return o;
      if ("error" in r)
        return (err(`Periodo ${o.n}: ${r.error}`), { ...o, estado: "err" });
      if (r.fin < r.inicio)
        return (
          err(`Periodo ${o.n}: la fecha de fin es anterior al inicio`),
          { ...o, estado: "err" }
        );
      const sa = semestre(r.inicio),
        sb = semestre(r.fin),
        mitad = j < 2 ? "1" : "2";
      const celda: Celda = {
        ...o,
        estado: "ok",
        inicio: r.inicio,
        fin: r.fin,
        dias: habiles(r.inicio, r.fin, x.inhabiles),
      };
      if (sa !== sb) {
        celda.estado = "err";
        err(
          `Periodo ${o.n}: cruza de ${sa.endsWith("1") ? "junio a julio" : "diciembre a enero"}. ${j === 1 || j === 2 ? "Los Periodos 2 y 3 no pueden unirse: son de semestres distintos" : "Cada periodo queda dentro de su semestre"}`,
        );
      } else if (!sa.endsWith(mitad)) {
        celda.estado = "err";
        err(
          `Periodo ${o.n}: las fechas caen en ${mitad === "1" ? "julio a diciembre; los Periodos 1 y 2 van de enero a junio" : "enero a junio; los Periodos 3 y 4 van de julio a diciembre"}`,
        );
      }
      return celda;
    });
    if (!celdas.some((o) => o.estado !== "vacia") && nivel !== "err")
      err("Sin fechas capturadas en los 4 periodos");

    const bloques: Bloque[] = [];
    for (const [ia, ib] of [
      [0, 1],
      [2, 3],
    ] as const) {
      const A = celdas[ia]!,
        B = celdas[ib]!,
        par = `Periodos ${A.n} y ${B.n}`;
      const iguales =
        A.estado === "ok" &&
        B.estado === "ok" &&
        A.inicio === B.inicio &&
        A.fin === B.fin;
      const candidatos: { o: Celda; etiqueta: string; vale?: boolean }[] = [];
      if (
        A.estado === "ok" &&
        (B.estado === "vacia" || iguales) &&
        A.dias === 10
      ) {
        A.une = true;
        B.estado = "unida";
        candidatos.push({ o: A, etiqueta: `Periodos ${A.n} + ${B.n}` });
      } else if (B.estado === "ok" && A.estado === "vacia" && B.dias === 10) {
        B.une = true;
        A.estado = "unida";
        candidatos.push({ o: B, etiqueta: `Periodos ${A.n} + ${B.n}` });
      } else {
        for (const o of [A, B]) {
          if (o.estado !== "ok") continue;
          if (o.dias !== 5) {
            o.estado = "err";
            err(
              `Periodo ${o.n}: suma ${o.dias} ${o.dias === 1 ? "día hábil" : "días hábiles"}. Cada periodo es de 5${o.dias === 10 ? `; para 10 seguidos deja vacío el Periodo ${o === A ? B.n : A.n}` : `, o de 10 si une los Periodos ${A.n} y ${B.n}`}`,
            );
            continue;
          }
          candidatos.push({ o, etiqueta: `Periodo ${o.n}` });
        }
      }
      const [u, v] = candidatos;
      if (u && v && u.o.inicio! <= v.o.fin! && u.o.fin! >= v.o.inicio!) {
        u.o.estado = v.o.estado = "err";
        err(`${par}: las fechas se empalman`);
        continue;
      }
      if (u && v && v.o.inicio! < u.o.inicio!)
        info(
          `El Periodo ${B.n} es anterior al Periodo ${A.n}; se guardan en orden de fechas`,
        );
      for (const cand of candidatos) {
        const o = cand.o,
          a = dia(o.inicio!),
          b = dia(o.fin!);
        if (p) {
          const seis = seisMeses(p.fechaIngreso);
          if (o.inicio! < seis) {
            o.estado = "err";
            err(
              `${cand.etiqueta}: aún no cumple 6 meses; tiene derecho desde el ${fechaMedia(seis)}`,
            );
            continue;
          }
          const choque = x.periodos.find(
            (e) => e.colaborador === p.id && e.a <= b && e.b >= a,
          );
          if (choque) {
            o.estado = "err";
            err(
              `${cand.etiqueta}: se empalma con su ${choque.ranura.toLowerCase()} ya registrado (${rango(choque.inicio, choque.fin)})`,
            );
            continue;
          }
          const lic = x.licencias.find(
            (l) =>
              l.colaborador === p.id && dia(l.inicio) <= b && dia(l.fin) >= a,
          );
          if (lic) {
            o.estado = "warn";
            warn(
              `${cand.etiqueta}: coincide con la licencia médica ${lic.folio}; quedará para reprogramación`,
            );
          }
          const festivos = inhabilesEn(o.inicio!, o.fin!, x.inhabiles);
          if (festivos.length)
            info(
              `${cand.etiqueta}: se extiende por ${festivos.map((h) => h.nombre).join(", ")} (no se descuenta)`,
            );
        }
        cand.vale = true;
      }
      const validos = candidatos.filter((cnd) => cnd.vale);
      if (p && validos.length) {
        const k = semestre(validos[0]!.o.inicio!);
        const st = saldo(
          p.fechaIngreso,
          k,
          x.periodos.filter((e) => e.colaborador === p.id),
          hoy,
        );
        const total = validos.reduce((n, cnd) => n + cnd.o.dias!, 0);
        if (!st.derecho || total > st.disponibles) {
          for (const cnd of validos) cnd.o.estado = "err";
          err(
            !st.derecho
              ? `${par}: no tiene derecho en el ${etiquetaSemestre(k)}`
              : `${par}: suman ${total} días y solo le quedan ${st.disponibles} de ${st.derecho} en el ${etiquetaSemestre(k)}`,
          );
          continue;
        }
      }
      for (const cnd of validos)
        bloques.push({
          inicio: cnd.o.inicio!,
          fin: cnd.o.fin!,
          dias: cnd.o.dias!,
          etiqueta: cnd.etiqueta,
        });
    }
    return {
      fila,
      numero,
      nombre,
      persona: p,
      celdas,
      mensajes,
      nivel,
      bloques,
    };
  });
}

/** Renglones que se importan: los válidos y los que tienen advertencias, salvo que se excluyan. */
export const seImporta = (f: FilaCarga, excluidas: ReadonlySet<number>) =>
  f.nivel === "ok" || (f.nivel === "warn" && !excluidas.has(f.fila));

// ---------- Plantilla ----------

export const ENCABEZADO_CSV =
  "N.º de empleado,Nombre,Periodo 1,Periodo 2,Periodo 3,Periodo 4";

export function plantillaCsv(año: number): string {
  return [
    ENCABEZADO_CSV,
    `30114,APELLIDO PATERNO APELLIDO MATERNO NOMBRE,08/02/${año} al 12/02/${año},03/05/${año} al 07/05/${año},02/08/${año} al 06/08/${año},06/12/${año} al 10/12/${año}`,
    `30115,APELLIDO PATERNO APELLIDO MATERNO NOMBRE,01/03/${año} al 12/03/${año},,09/08/${año} al 13/08/${año},08/11/${año} al 12/11/${año}`,
  ].join("\n");
}

/**
 * Archivo de prueba para conocer la carga sin preparar uno: gente sin periodos en el año,
 * con casos válidos, advertencias y errores. Datos de prueba, no un programa real.
 */
export function archivoEjemplo(
  plantilla: readonly Colaborador[],
  periodos: readonly PeriodoCalculado[],
  año: number,
): string {
  const Y = año;
  const libres = plantilla.filter(
    (c) =>
      seisMeses(c.fechaIngreso) <= `${Y}-01-01` &&
      !periodos.some(
        (e) => e.colaborador === c.id && e.inicio.startsWith(String(Y)),
      ),
  );
  const casos: (readonly [string, string, string, string, string?])[] = [
    [
      `08/02/${Y} al 12/02/${Y}`,
      `03/05/${Y} al 07/05/${Y}`,
      `02/08/${Y} al 06/08/${Y}`,
      `06/12/${Y} al 10/12/${Y}`,
    ],
    [
      `01/03/${Y} al 12/03/${Y}`,
      "",
      `12/07/${Y} al 16/07/${Y}`,
      `11/10/${Y} al 15/10/${Y}`,
    ],
    [
      `15 al 19 de febrero de ${Y}`,
      `12 al 16 abr ${Y}`,
      `9 al 20 ago ${Y}`,
      `9 al 20 ago ${Y}`,
    ],
    [
      `22/02/${Y} al 26/02/${Y}`,
      `14/06/${Y} al 18/06/${Y}`,
      `19/07/${Y} al 23/07/${Y}`,
      `13/12/${Y} al 17/12/${Y}`,
      " ROSALES",
    ],
    ["", "", `06/09/${Y} al 10/09/${Y}`, `22/11/${Y} al 26/11/${Y}`],
    [`11/01/${Y} al 15/01/${Y}`, `21/06/${Y} al 02/07/${Y}`, "", ""],
    [
      `08/03/${Y} al 12/03/${Y}`,
      `19/04/${Y} al 22/04/${Y}`,
      `16/08/${Y} al 20/08/${Y}`,
      "",
    ],
    [`01/03/${Y} al 12/03/${Y}`, `05/04/${Y} al 09/04/${Y}`, "", ""],
  ];
  const celda = (v: string) => (v.includes(",") ? `"${v}"` : v);
  const nombre = (c: Colaborador) =>
    `${c.apellidoPaterno} ${c.apellidoMaterno} ${c.nombre}`.toUpperCase();
  const filas = casos.flatMap(([a, b, c, d, extra], i) => {
    const p = libres[i];
    return p ? [[p.numero, nombre(p) + (extra ?? ""), a, b, c, d]] : [];
  });
  filas.push([
    "39999",
    "SIN REGISTRO EN DIRECTORIO",
    `01/02/${Y} al 05/02/${Y}`,
    "",
    "",
    "",
  ]);
  if (libres[0])
    filas.push([
      libres[0].numero,
      nombre(libres[0]),
      "",
      "",
      `04/10/${Y} al 08/10/${Y}`,
      "",
    ]);
  return [ENCABEZADO_CSV, ...filas.map((f) => f.map(celda).join(","))].join(
    "\n",
  );
}
