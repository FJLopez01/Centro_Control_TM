/** Fechas en ISO (AAAA-MM-DD). */

/** lft = descanso obligatorio por la Ley Federal del Trabajo · emp = día inhábil por acuerdo interno. */
export type TipoInhabil = 'lft' | 'emp';

export interface DiaInhabil {
  readonly fecha: string;
  readonly nombre: string;
  readonly tipo: TipoInhabil;
  /** Fundamento: artículo de la LFT o acuerdo interno. */
  readonly base: string;
  /** Un día desactivado en Configuración sí se trabaja (y sí descuenta). */
  readonly activo: boolean;
}

/**
 * Periodo de vacaciones programado. Se guarda como inicio + días hábiles: su fin se
 * recorre con fines de semana y días inhábiles, que no se descuentan.
 */
export interface PeriodoVacaciones {
  readonly id: string;
  readonly colaborador: string;
  readonly inicio: string;
  /** 5 = un periodo · 10 = los dos periodos del semestre unidos. */
  readonly dias: number;
  /** Folio de la solicitud firmada que lo modificó; vacío si sigue como se programó. */
  readonly solicitud: string;
}

/** pend = con el Director · apr = aprobada, pendiente de firma · rec = rechazada · fir = firmada (aplicada). */
export type EstadoSolicitud = 'pend' | 'apr' | 'rec' | 'fir';

/** Solicitud de cambio de fechas de un periodo. */
export interface SolicitudCambio {
  readonly id: string;
  readonly folio: string;
  readonly colaborador: string;
  /** Periodo que se quiere mover. */
  readonly periodo: string;
  readonly inicio: string;
  readonly fin: string;
  readonly estado: EstadoSolicitud;
  readonly fechaSolicitud: string;
}

/** Licencia médica registrada en Incidencias: el periodo que coincide se reprograma y no descuenta saldo. */
export interface LicenciaMedica {
  readonly id: string;
  readonly folio: string;
  readonly colaborador: string;
  readonly inicio: string;
  readonly fin: string;
}

export interface ProgramaVacaciones {
  readonly periodos: readonly PeriodoVacaciones[];
  readonly solicitudes: readonly SolicitudCambio[];
  readonly inhabiles: readonly DiaInhabil[];
  readonly licencias: readonly LicenciaMedica[];
}
