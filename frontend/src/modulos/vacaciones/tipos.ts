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

/** Periodo que entra por la Carga masiva: inicio + días hábiles (5, o 10 si une dos). */
export interface NuevoPeriodo {
  readonly colaborador: string;
  readonly inicio: string;
  readonly dias: number;
}

/** pend = con el Director · apr = aprobada, pendiente de firma · rec = rechazada · fir = firmada (aplicada). */
export type EstadoSolicitud = 'pend' | 'apr' | 'rec' | 'fir';

/** Medio por el que el colaborador entregó la solicitud (el registro es interno). */
export type CanalSolicitud = 'Escrito firmado' | 'Correo institucional' | 'En ventanilla';
export const CANALES: readonly CanalSolicitud[] = ['Escrito firmado', 'Correo institucional', 'En ventanilla'];

export interface EventoSolicitud {
  readonly texto: string;
  readonly fecha: string;
}

/** Solicitud de cambio de fechas de un periodo: la aprueba el Director del área y la firma la Coordinación. */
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
  readonly canal: CanalSolicitud;
  readonly motivo: string;
  /** Quién la registró. */
  readonly registro: string;
  /** Fechas del periodo antes del cambio. */
  readonly original: { readonly inicio: string; readonly fin: string };
  /** Director que aprobó o rechazó, y cuándo; vacíos mientras está pendiente. */
  readonly resolvio: string;
  readonly fechaResolucion: string;
  readonly motivoRechazo: string;
  readonly firmo: string;
  readonly fechaFirma: string;
  readonly historial: readonly EventoSolicitud[];
}

/** Datos que captura el personal administrativo al registrar una solicitud. */
export interface NuevaSolicitud {
  readonly colaborador: string;
  readonly periodo: string;
  readonly inicio: string;
  readonly motivo: string;
  readonly canal: CanalSolicitud;
  readonly fechaSolicitud: string;
  readonly registro: string;
  /** Texto del turno en el historial, p. ej. «turnada a Raúl Medina». */
  readonly turno: string;
}

export type Resolucion =
  | { readonly accion: 'apr'; readonly quien: string; readonly cargo: string }
  | { readonly accion: 'rec'; readonly quien: string; readonly cargo: string; readonly motivo: string }
  | { readonly accion: 'fir'; readonly quien: string; readonly cargo: string };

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
