/**
 * Contratos de la capa de servicios.
 * La interfaz solo conoce estas firmas; la implementación local (servicios/local)
 * se reemplaza por la del API (FastAPI + PostgreSQL) sin tocar componentes.
 */
import type { AvisoCruce, DatosIncidencias, Incidencia } from '../modulos/incidencias/tipos';
import type { ModuloId } from '../config/modulos';
import type { Estructura } from '../modulos/colaboradores/catalogos';
import type { CapturaMovimiento, Movimiento } from '../modulos/colaboradores/reglasMovimientos';
import type { DiaInhabil, NuevaSolicitud, NuevoPeriodo, ProgramaVacaciones, Resolucion, SolicitudCambio } from '../modulos/vacaciones/tipos';
import type { Colaborador, FormularioAlta } from '../modulos/colaboradores/tipos';

export interface Usuario {
  readonly id: string;
  readonly nombre: string;
  readonly nombreCorto: string;
  readonly iniciales: string;
  readonly area: string;
}

export interface Credenciales {
  readonly usuario: string;
  readonly contrasena: string;
  readonly recordar: boolean;
}

export type ResultadoAcceso =
  | { readonly ok: true; readonly usuario: Usuario }
  | { readonly ok: false; readonly motivo: 'credenciales'; readonly intentosRestantes: number }
  | { readonly ok: false; readonly motivo: 'bloqueado'; readonly minutos: number }
  | { readonly ok: false; readonly motivo: 'conexion' };

export interface ServicioAcceso {
  iniciarSesion(credenciales: Credenciales): Promise<ResultadoAcceso>;
  cerrarSesion(): Promise<void>;
  /** Sesión vigente al abrir la aplicación (sin red). */
  sesionActual(): Usuario | null;
}

export interface IndicadorPulso {
  readonly valor: number;
  readonly etiqueta: string;
  readonly nota: string;
}

export interface MetricaModulo {
  readonly valor: number;
  readonly etiqueta: string;
  readonly nota: string;
}

export interface ResumenGeneral {
  readonly pulso: readonly IndicadorPulso[];
  readonly modulos: Readonly<Record<ModuloId, MetricaModulo>>;
}

export interface ServicioResumen {
  obtenerResumen(): Promise<ResumenGeneral>;
}

export type ResultadoAlta =
  | { readonly ok: true; readonly colaborador: Colaborador }
  | { readonly ok: false; readonly mensaje: string };

export type ResultadoMovimiento =
  | { readonly ok: true; readonly colaborador: Colaborador; readonly movimiento: Movimiento }
  | { readonly ok: false; readonly mensaje: string };

export type ResultadoEstructura =
  | { readonly ok: true; readonly colaboradores: readonly Colaborador[] }
  | { readonly ok: false; readonly mensaje: string };

export interface ServicioColaboradores {
  listar(): Promise<readonly Colaborador[]>;
  /** Registra el alta. Las reglas se validan también del lado del servidor. */
  registrar(alta: FormularioAlta): Promise<ResultadoAlta>;
  /** Aplica un movimiento (información, puesto, comisión o baja) y lo deja en la bitácora. */
  aplicarMovimiento(id: string, movimiento: CapturaMovimiento): Promise<ResultadoMovimiento>;
  /** Bitácora completa, más reciente primero. */
  listarMovimientos(): Promise<readonly Movimiento[]>;
  /** Guarda la estructura orgánica editada y reubica a quien cambie de plaza; devuelve la plantilla actualizada. */
  guardarEstructura(estructura: Estructura): Promise<ResultadoEstructura>;
}

export interface ServicioVacaciones {
  /** Periodos programados, solicitudes de cambio, días inhábiles y licencias médicas vigentes. */
  programa(): Promise<ProgramaVacaciones>;
  /** Registra una solicitud de cambio y la turna al Director del área. */
  registrarSolicitud(n: NuevaSolicitud): Promise<SolicitudCambio>;
  /** Aprueba o rechaza (Director) o firma (Coordinación); la firma mueve el periodo. */
  resolverSolicitud(id: string, r: Resolucion): Promise<SolicitudCambio>;
  /** Agrega al programa los periodos ya validados de una Carga masiva; devuelve cuántos guardó. */
  importarPeriodos(lista: readonly NuevoPeriodo[]): Promise<number>;
  /** Reemplaza el catálogo de días inhábiles; las fechas de fin de los periodos se recalculan con él. */
  guardarInhabiles(lista: readonly DiaInhabil[]): Promise<void>;
}

export interface ServicioIncidencias {
  /** Bitácora de incidencias con su PDF y los avisos de cruce de licencia médica con vacaciones. */
  listar(): Promise<DatosIncidencias>;
  /** Guarda la incidencia con su PDF; si es licencia médica devuelve los avisos de cruce que generó. */
  registrar(n: Omit<Incidencia, 'id'>): Promise<{ readonly incidencia: Incidencia; readonly avisos: readonly AvisoCruce[] }>;
}

export interface Servicios {
  readonly acceso: ServicioAcceso;
  readonly resumen: ServicioResumen;
  readonly colaboradores: ServicioColaboradores;
  readonly vacaciones: ServicioVacaciones;
  readonly incidencias: ServicioIncidencias;
}
