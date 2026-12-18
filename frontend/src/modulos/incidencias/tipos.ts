/** Fechas en ISO (AAAA-MM-DD). */

export type TipoIncidencia = "avi" | "ofc" | "lor" | "lmd" | "amo" | "act";

export interface PdfAdjunto {
  readonly nombre: string;
  readonly kb: number;
  readonly paginas: number;
}

/** Registro de la bitácora; todo registro llega con su documento en PDF. */
export interface Incidencia {
  readonly id: string;
  readonly folio: string;
  readonly tipo: TipoIncidencia;
  readonly colaborador: string;
  /** Fecha en que se capturó. */
  readonly registro: string;
  readonly inicio: string;
  /** Igual a inicio en los tipos de un solo día. */
  readonly fin: string;
  /** Motivo, modalidad o institución, según el tipo. */
  readonly subtipo: string;
  /** Lugar de la comisión o testigos del acta; vacío en los demás tipos. */
  readonly texto: string;
  readonly observaciones: string;
  readonly referencia: string;
  readonly pdf: PdfAdjunto;
}

/** env = enviado al colaborador, pendiente de reprogramar · rep = ya pidió el cambio de fechas. */
export type EstadoAviso = "env" | "rep";

/** Licencia médica que cae sobre un periodo de vacaciones programado. */
export interface AvisoCruce {
  readonly id: string;
  readonly incidencia: string;
  readonly colaborador: string;
  readonly periodo: string;
  /** Días hábiles que se cruzan; no se descuentan del saldo. */
  readonly dias: readonly string[];
  readonly estado: EstadoAviso;
  readonly fecha: string;
}

export interface DatosIncidencias {
  readonly incidencias: readonly Incidencia[];
  readonly avisos: readonly AvisoCruce[];
}

export interface DefTipo {
  readonly id: TipoIncidencia;
  readonly nombre: string;
  readonly plural: string;
  readonly corto: string;
  readonly sigla: string;
  readonly color: string;
  readonly tinte: string;
  /** Tiene periodo (inicio y fin) en lugar de una sola fecha. */
  readonly rango: boolean;
  readonly paginas: readonly [number, number];
  readonly etiquetaFecha: string;
  readonly etiquetaSubtipo: string;
  readonly subtipos: readonly string[];
  readonly etiquetaTexto: string;
  readonly etiquetaObservaciones: string;
}

export const TIPOS: readonly DefTipo[] = [
  {
    id: "avi",
    nombre: "Aviso de incidencia",
    plural: "Avisos de incidencias",
    corto: "Avisos",
    sigla: "AV",
    color: "#B0341D",
    tinte: "#F8E3DE",
    rango: false,
    paginas: [1, 1],
    etiquetaFecha: "Fecha del evento",
    etiquetaSubtipo: "Motivo del aviso",
    subtipos: [
      "Falta injustificada",
      "Retardo",
      "Omisión de registro",
      "Salida anticipada",
    ],
    etiquetaTexto: "",
    etiquetaObservaciones: "Descripción de la incidencia",
  },
  {
    id: "ofc",
    nombre: "Oficio de comisión",
    plural: "Oficios de comisión",
    corto: "Comisiones",
    sigla: "OC",
    color: "#3A3FD1",
    tinte: "#E2E3FB",
    rango: true,
    paginas: [1, 2],
    etiquetaFecha: "Periodo de la comisión",
    etiquetaSubtipo: "Tipo de comisión",
    subtipos: [
      "Apoyo operativo",
      "Capacitación",
      "Supervisión",
      "Representación institucional",
    ],
    etiquetaTexto: "Lugar de la comisión",
    etiquetaObservaciones: "Objeto de la comisión",
  },
  {
    id: "lor",
    nombre: "Licencia ordinaria",
    plural: "Licencias ordinarias",
    corto: "L. ordinarias",
    sigla: "LO",
    color: "#0C6E57",
    tinte: "#DDF1EA",
    rango: true,
    paginas: [1, 2],
    etiquetaFecha: "Periodo de la licencia",
    etiquetaSubtipo: "Goce de sueldo",
    subtipos: ["Con goce de sueldo", "Sin goce de sueldo"],
    etiquetaTexto: "",
    etiquetaObservaciones: "Motivo de la licencia",
  },
  {
    id: "lmd",
    nombre: "Licencia médica",
    plural: "Licencias médicas",
    corto: "L. médicas",
    sigla: "LM",
    color: "#196B8E",
    tinte: "#DCEEF6",
    rango: true,
    paginas: [1, 3],
    etiquetaFecha: "Periodo de incapacidad",
    etiquetaSubtipo: "Institución que la expide",
    subtipos: [
      "ISSSTE",
      "IMSS",
      "Servicio médico militar",
      "Médico particular",
    ],
    etiquetaTexto: "",
    etiquetaObservaciones: "Diagnóstico o motivo",
  },
  {
    id: "amo",
    nombre: "Amonestación",
    plural: "Amonestaciones",
    corto: "Amonestaciones",
    sigla: "AM",
    color: "#8F5806",
    tinte: "#FBEBCB",
    rango: false,
    paginas: [2, 2],
    etiquetaFecha: "Fecha de la falta",
    etiquetaSubtipo: "Falta que se amonesta",
    subtipos: [
      "Faltas reiteradas",
      "Retardos acumulados",
      "Incumplimiento de funciones",
      "Conducta indebida",
    ],
    etiquetaTexto: "",
    etiquetaObservaciones: "Hechos y exhorto",
  },
  {
    id: "act",
    nombre: "Acta administrativa",
    plural: "Actas administrativas",
    corto: "Actas",
    sigla: "AA",
    color: "#17161A",
    tinte: "#E4E2DE",
    rango: false,
    paginas: [3, 4],
    etiquetaFecha: "Fecha de levantamiento",
    etiquetaSubtipo: "Motivo del acta",
    subtipos: [
      "Abandono de labores",
      "Daño a equipo",
      "Incumplimiento de protocolo",
      "Altercado en servicio",
    ],
    etiquetaTexto: "Testigos de asistencia",
    etiquetaObservaciones: "Relación de hechos",
  },
];

export const TIPO: Readonly<Record<TipoIncidencia, DefTipo>> =
  Object.fromEntries(TIPOS.map((t) => [t.id, t])) as Record<
    TipoIncidencia,
    DefTipo
  >;
