/**
 * Datos sintéticos de la implementación local.
 * Ninguno corresponde a personas reales ni al padrón. Se eliminan al conectar el API;
 * la interfaz nunca los rotula como «prueba» porque su forma es idéntica a la real.
 */
import type { ResumenGeneral, Usuario } from '../contratos';

export interface CuentaLocal {
  readonly usuario: string;
  readonly contrasena: string;
  readonly perfil: Usuario;
}

export const CUENTAS_LOCALES: readonly CuentaLocal[] = [
  {
    usuario: 'elena.ruiz@cgofp.gob.mx',
    contrasena: 'Control2026',
    perfil: {
      id: 'u-0001',
      nombre: 'Elena Ruiz',
      nombreCorto: 'Elena',
      iniciales: 'ER',
      area: 'Coordinación Operativa',
    },
  },
];

export const RESUMEN_LOCAL: ResumenGeneral = {
  pulso: [
    { valor: 1284, etiqueta: 'Plantilla vigente', nota: '+4 altas esta semana' },
    { valor: 37, etiqueta: 'De vacaciones hoy', nota: '2.9 % de la plantilla' },
    { valor: 23, etiqueta: 'Solicitudes pendientes', nota: '8 vencen esta semana' },
    { valor: 65, etiqueta: 'Incidencias en el año', nota: '1 cruce con vacaciones por reprogramar' },
  ],
  modulos: {
    colaboradores: { valor: 1284, etiqueta: 'colaboradores vigentes', nota: '6 movimientos por validar' },
    vacaciones: { valor: 12, etiqueta: 'cambios de vacaciones en proceso', nota: '11 personas de vacaciones hoy' },
    incidencias: { valor: 65, etiqueta: 'incidencias registradas en el año', nota: '1 licencia médica se cruza con vacaciones' },
  },
};
