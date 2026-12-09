/**
 * Catálogo de módulos y secciones del Centro de Control.
 * Es la única fuente para el menú de bienvenida, el cambio de módulo, la subnavegación y las rutas.
 */
export type ModuloId = 'colaboradores' | 'vacaciones' | 'incidencias';

export interface Seccion {
  /** Segmento de ruta: /colaboradores/<ruta> */
  readonly ruta: string;
  readonly etiqueta: string;
  /** Qué resuelve la sección; se muestra mientras se implementa. */
  readonly alcance: readonly string[];
}

export interface Modulo {
  readonly id: ModuloId;
  readonly numero: string;
  readonly nombre: string;
  readonly color: string;
  readonly colorSuave: string;
  /** Palabra en contorno al fondo del módulo. */
  readonly palabraFondo: string;
  /** Texto del menú de bienvenida. */
  readonly descripcion: string;
  readonly etiquetas: readonly string[];
  /** Texto corto en el menú «Cambiar módulo». */
  readonly resumen: string;
  /** Complemento del corte en el encabezado. */
  readonly contexto: string;
  readonly secciones: readonly Seccion[];
}

export const MODULOS: readonly Modulo[] = [
  {
    id: 'colaboradores',
    numero: '01',
    nombre: 'Colaboradores',
    color: '#3A3FD1',
    colorSuave: '#ECEBFB',
    palabraFondo: 'Equipo',
    descripcion:
      'Control de plantilla, expedientes digitales, altas, bajas, comisionados y movimientos laborales.',
    etiquetas: ['Expedientes', 'Altas y bajas', 'Comisionados', 'Movimientos'],
    resumen: 'Directorio, comisionados y organigrama',
    contexto: 'plantilla de la Coordinación General de Operación Ferroviaria de Pasajeros',
    secciones: [
      {
        ruta: 'dashboard',
        etiqueta: 'Dashboard',
        alcance: ['Plantilla vigente', 'Distribución por Dirección', 'Movimientos por validar'],
      },
      {
        ruta: 'directorio',
        etiqueta: 'Directorio',
        alcance: ['Credenciales', 'Búsqueda', 'Filtros', 'Paginación de 10', 'Nuevo colaborador'],
      },
      {
        ruta: 'comisionados',
        etiqueta: 'Comisionados',
        alcance: ['Recibidos', 'Enviados', 'Oficios de comisión'],
      },
      {
        ruta: 'movimientos',
        etiqueta: 'Movimientos',
        alcance: ['Altas', 'Bajas', 'Cambios de plaza', 'Folios MOV'],
      },
      {
        ruta: 'organigrama',
        etiqueta: 'Organigrama',
        alcance: ['Vista completa', 'Vista por Dirección', 'Administración de plazas'],
      },
    ],
  },
  {
    id: 'vacaciones',
    numero: '02',
    nombre: 'Vacaciones',
    color: '#0F7B62',
    colorSuave: '#DDF1EA',
    palabraFondo: 'Descanso',
    descripcion:
      'Programación anual, control de periodos, solicitudes y modificaciones de calendario.',
    etiquetas: ['Programa anual', 'Periodos', 'Solicitudes', 'Calendario'],
    resumen: 'Calendario, periodos y solicitudes',
    contexto: 'Periodos 1 y 2 en el Semestre 1 · Periodos 3 y 4 en el Semestre 2',
    secciones: [
      {
        ruta: 'calendario',
        etiqueta: 'Calendario',
        alcance: ['Vista mensual', 'Color por Dirección', 'Cruces con incidencias'],
      },
      {
        ruta: 'vacacionista',
        etiqueta: 'Vacacionista',
        alcance: ['Saldo por colaborador', 'Periodos 1 a 4', 'Historial'],
      },
      {
        ruta: 'solicitudes',
        etiqueta: 'Solicitudes',
        alcance: ['Cambio de periodo', 'Firma en dos pasos', 'Folios SV'],
      },
      {
        ruta: 'carga-masiva',
        etiqueta: 'Carga masiva',
        alcance: ['N.º de empleado', 'Nombre', 'Periodo 1 a 4', 'Validación por fila'],
      },
      {
        ruta: 'documentos',
        etiqueta: 'Documentos',
        alcance: ['Remisión de periodos', 'Solicitud de cambio', 'Formatos Word'],
      },
      {
        ruta: 'configuracion',
        etiqueta: 'Configuración',
        alcance: ['Días inhábiles', 'Firmantes', 'Portal de autoservicio'],
      },
    ],
  },
  {
    id: 'incidencias',
    numero: '03',
    nombre: 'Incidencias',
    color: '#C63D24',
    colorSuave: '#FDF3F1',
    palabraFondo: 'Expediente',
    descripcion:
      'Expediente documental en PDF: avisos, oficios de comisión, licencias, amonestaciones y actas.',
    etiquetas: ['Bitácora', 'Expedientes', 'PDF', 'Avisos'],
    resumen: 'Bitácora, expedientes y avisos',
    contexto: 'todos los registros llegan en .PDF',
    secciones: [
      {
        ruta: 'bitacora',
        etiqueta: 'Bitácora',
        alcance: ['Seis tipos de incidencia', 'Registro con PDF', 'Visor'],
      },
      {
        ruta: 'expedientes',
        etiqueta: 'Expedientes',
        alcance: ['Por colaborador', 'Documentos en PDF', 'Línea de tiempo'],
      },
      {
        ruta: 'avisos',
        etiqueta: 'Avisos de cruce',
        alcance: ['Licencia médica × vacaciones', 'Reprogramación'],
      },
    ],
  },
];

export function obtenerModulo(id: ModuloId): Modulo {
  const modulo = MODULOS.find((m) => m.id === id);
  if (!modulo) throw new Error(`Módulo desconocido: ${id}`);
  return modulo;
}

export function rutaModulo(modulo: Modulo): string {
  const primera = modulo.secciones[0];
  return primera ? `/${modulo.id}/${primera.ruta}` : `/${modulo.id}`;
}
