/**
 * Contratos de la capa de servicios.
 * La interfaz solo conoce estas firmas; la implementación local (servicios/local)
 * se reemplaza por la del API (FastAPI + PostgreSQL) sin tocar componentes.
 */
import type { ModuloId } from '../config/modulos';
import type { CapturaMovimiento, Movimiento } from '../modulos/colaboradores/reglasMovimientos';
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

export interface ServicioColaboradores {
  listar(): Promise<readonly Colaborador[]>;
  /** Registra el alta. Las reglas se validan también del lado del servidor. */
  registrar(alta: FormularioAlta): Promise<ResultadoAlta>;
  /** Aplica un movimiento (información, puesto, comisión o baja) y lo deja en la bitácora. */
  aplicarMovimiento(id: string, movimiento: CapturaMovimiento): Promise<ResultadoMovimiento>;
  /** Bitácora completa, más reciente primero. */
  listarMovimientos(): Promise<readonly Movimiento[]>;
}

export interface Servicios {
  readonly acceso: ServicioAcceso;
  readonly resumen: ServicioResumen;
  readonly colaboradores: ServicioColaboradores;
}
