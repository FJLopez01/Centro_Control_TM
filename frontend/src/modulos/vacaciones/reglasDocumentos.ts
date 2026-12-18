import { crearDocx, parrafo, tabla } from "../../utilidades/docx";
import { DIRECCIONES } from "../colaboradores/catalogos";
import { nombreCompleto } from "../colaboradores/reglas";
import {
  etiquetaSemestre,
  fechaLarga,
  habiles,
  rango,
  semestre,
} from "./reglas";
import { ETIQUETA_ESTADO, titular } from "./reglasSolicitudes";
import type { SolicitudCambio } from "./tipos";
import type { DatosVacaciones } from "./usePrograma";

export interface FilaRemision {
  readonly numero: string;
  readonly nombre: string;
  readonly direccion: string;
  readonly denominacion: string;
  readonly sede: string;
  readonly periodo: string;
  readonly fechas: string;
  readonly dias: number;
  readonly licencia: boolean;
}

const orden = (id: string) => DIRECCIONES.findIndex((d) => d.id === id);

/** Periodos programados del año, por Dirección y apellido; '' = las 3 direcciones. */
export function filasRemision(
  d: DatosVacaciones,
  año: number,
  direccion: string,
): FilaRemision[] {
  return d.periodos
    .flatMap((e) => {
      const p = d.personas.get(e.colaborador);
      return p &&
        e.inicio.startsWith(String(año)) &&
        (!direccion || p.direccion === direccion)
        ? [{ e, p }]
        : [];
    })
    .sort(
      (x, y) =>
        orden(x.p.direccion) - orden(y.p.direccion) ||
        (x.p.apellidoPaterno + x.p.nombre).localeCompare(
          y.p.apellidoPaterno + y.p.nombre,
        ) ||
        x.e.a - y.e.a,
    )
    .map(({ e, p }) => ({
      numero: p.numero,
      nombre: nombreCompleto(p),
      direccion:
        p.direccion === "cg"
          ? "CG"
          : (DIRECCIONES.find((x) => x.id === p.direccion)?.numero ?? ""),
      denominacion: p.denominacion,
      sede: p.sede,
      periodo: e.ranura,
      fechas: rango(e.inicio, e.fin),
      dias: e.dias,
      licencia: !!e.licencia,
    }));
}

const MEMBRETE =
  "TREN MAYA · COORDINACIÓN GENERAL DE OPERACIÓN FERROVIARIA DE PASAJEROS";

export function docxRemision(
  filas: readonly FilaRemision[],
  año: number,
  alcance: string,
  hoy: string,
): Blob {
  return crearDocx(
    parrafo(MEMBRETE, { negrita: true, centrado: true, tamaño: 22 }) +
      parrafo(`Formato para Remisión de los Periodos Vacacionales ${año}`, {
        negrita: true,
        centrado: true,
        tamaño: 28,
        despues: 120,
      }) +
      parrafo(alcance, { centrado: true }) +
      parrafo(
        `Fecha de emisión: ${fechaLarga(hoy)} · Documento generado con datos de prueba`,
        { centrado: true, tamaño: 16, despues: 240 },
      ) +
      tabla(
        [
          "#",
          "N.º",
          "Nombre completo",
          "Dir.",
          "Denominación",
          "Sede",
          "Periodo",
          "Fechas",
          "Días efectivos",
        ],
        filas.map((r, i) => [
          String(i + 1),
          r.numero,
          r.nombre,
          r.direccion,
          r.denominacion,
          r.sede,
          r.periodo,
          r.fechas + (r.licencia ? " (reprogramar por licencia médica)" : ""),
          String(r.dias),
        ]),
      ) +
      parrafo(" ", { despues: 400 }) +
      parrafo(
        "Semestre 1: enero a junio (Periodos 1 y 2) · Semestre 2: julio a diciembre (Periodos 3 y 4) · periodos de 5 días efectivos, o 10 si se unen los dos del semestre · los días no usados no se acumulan.",
        { tamaño: 16, despues: 300 },
      ) +
      parrafo(
        "Elaboró: ______________________          Vo. Bo. Directores: ______________________          Coordinación de la CGOFP: ______________________",
        { tamaño: 18 },
      ),
  );
}

/** Campos del formato de cambio, tal como se muestran en la vista previa y en el .docx. */
export function camposSolicitud(s: SolicitudCambio, d: DatosVacaciones) {
  const p = d.personas.get(s.colaborador)!;
  const dir = DIRECCIONES.find((x) => x.id === p.direccion);
  const ranura =
    d.periodos.find((e) => e.id === s.periodo)?.ranura ?? "Periodo";
  return {
    nombre: nombreCompleto(p),
    numero: p.numero,
    direccion: dir?.nombre ?? "",
    denominacion: p.denominacion,
    sede: p.sede,
    original: `${ranura} · ${rango(s.original.inicio, s.original.fin, true)}`,
    semestre: etiquetaSemestre(semestre(s.original.inicio)),
    nuevo: rango(s.inicio, s.fin, true),
    dias: habiles(s.inicio, s.fin, d.inhabiles),
    motivo: s.motivo,
    fecha: fechaLarga(s.fechaSolicitud),
    director: s.resolvio
      ? `${s.resolvio} (${titular(p.direccion, d.plantilla).cargo})`
      : "Pendiente",
    coordinacion: s.firmo || "Pendiente",
    estado: ETIQUETA_ESTADO[s.estado],
  };
}

export function docxSolicitud(s: SolicitudCambio, d: DatosVacaciones): Blob {
  const c = camposSolicitud(s, d);
  return crearDocx(
    parrafo(MEMBRETE, { negrita: true, centrado: true, tamaño: 22 }) +
      parrafo("Formato para Solicitud de Cambio de Vacaciones", {
        negrita: true,
        centrado: true,
        tamaño: 28,
        despues: 120,
      }) +
      parrafo(`Folio ${s.folio} · Documento generado con datos de prueba`, {
        centrado: true,
        tamaño: 16,
        despues: 240,
      }) +
      tabla(
        ["Campo", "Dato"],
        [
          ["Nombre completo", c.nombre],
          ["Número de empleado", c.numero],
          ["Dirección", c.direccion],
          ["Denominación", c.denominacion],
          ["Sede", c.sede],
          ["Periodo a modificar", `${c.original} · ${c.semestre}`],
          ["Fechas solicitadas", c.nuevo],
          ["Días efectivos", String(c.dias)],
          ["Motivo", c.motivo],
          ["Fecha de solicitud", c.fecha],
          ["Paso 1 · Director de la Dirección", c.director],
          ["Paso 2 · Coordinación de la CGOFP", c.coordinacion],
          ["Estado", c.estado],
        ],
      ) +
      parrafo(" ", { despues: 600 }) +
      parrafo(
        "Colaborador: ____________________          Director de la Dirección: ____________________          Coordinación de la CGOFP: ____________________",
        { tamaño: 18 },
      ),
  );
}
