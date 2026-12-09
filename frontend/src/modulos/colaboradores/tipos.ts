import type { Denominacion, DireccionId, DocumentoId, Genero, NivelSalarial, Sede } from './catalogos';

/**
 * act = Activo en CGOFP · com = Comisionado recibido de otra coordinación · baja = Baja ·
 * fin = comisionado recibido cuya comisión concluyó (regresó a su coordinación; el expediente se conserva).
 */
export type Estatus = 'act' | 'com' | 'baja' | 'fin';

/** RECIBIDA: de otra coordinación hacia CGOFP. ENVIADA: de CGOFP hacia otra (personal.comision.sentido). */
export type SentidoComision = 'recibida' | 'enviada';

export interface Comision {
  readonly sentido: SentidoComision;
  /** Coordinación de origen (recibida) o destino (enviada). Nunca CGOFP. */
  readonly coordinacion: string;
  readonly inicio: string;
  readonly fin: string;
  readonly oficio: string;
  readonly motivo: string;
  /** Fecha de conclusión; vacía mientras la comisión sigue activa. */
  readonly conclusion: string;
}
export type TipoPersonal = 'Civil' | 'Militar';
export type Contrato = 'Estructural' | 'Eventual';
export type Subgerente = 'A1' | 'A2';

export interface Colaborador {
  readonly id: string;
  readonly numero: string;
  readonly nombre: string;
  readonly apellidoPaterno: string;
  readonly apellidoMaterno: string;
  readonly genero: Genero;
  /** Fechas en ISO (AAAA-MM-DD). */
  readonly fechaNacimiento: string;
  readonly curp: string;
  readonly rfc: string;
  readonly telefono: string;
  readonly correo: string;
  readonly fechaIngreso: string;
  readonly tipoPersonal: TipoPersonal;
  readonly contrato: Contrato;
  readonly nivel: NivelSalarial;
  readonly grado: string;
  readonly escalon: string;
  readonly matricula: string;
  readonly coordinacion: string;
  readonly sede: Sede;
  readonly denominacion: Denominacion;
  readonly direccion: DireccionId;
  /** Clave del puesto en el organigrama; vacía para personal externo. */
  readonly puesto: string;
  /** Identificador de plaza (A1, A2…); vacío en plaza única. */
  readonly plaza: string;
  /** Solo maquinistas: Subgerente al que reportan. */
  readonly reportaA: Subgerente | '';
  /** Solo personal externo: puesto en su coordinación de origen. */
  readonly puestoOrigen: string;
  readonly estatus: Estatus;
  readonly fechaBaja: string;
  readonly motivoBaja: string;
  /** URL de la fotografía; vacía si no hay. */
  readonly foto: string;
  /** Nombre del archivo adjunto por documento; vacío si está pendiente. */
  readonly documentos: Readonly<Record<DocumentoId, string>>;
  /** Comisión vigente o la última registrada. Recibido sin vigencia registrada: null. */
  readonly comision: Comision | null;
}

/** Captura del alta: todos los campos empiezan vacíos. */
export interface FormularioAlta {
  numero: string;
  nombre: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  genero: Genero | '';
  fechaNacimiento: string;
  curp: string;
  rfc: string;
  telefono: string;
  correo: string;
  fechaIngreso: string;
  tipoPersonal: TipoPersonal | '';
  contrato: Contrato | '';
  nivel: NivelSalarial | '';
  grado: string;
  escalon: string;
  matricula: string;
  coordinacion: string;
  sede: Sede | '';
  denominacion: Denominacion | '';
  direccion: DireccionId | '';
  puesto: string;
  plaza: string;
  reportaA: Subgerente | '';
  puestoOrigen: string;
  foto: string;
  documentos: Record<DocumentoId, string>;
}

export type CampoAlta = Exclude<keyof FormularioAlta, 'documentos' | 'foto'>;
export type ErroresAlta = Partial<Record<CampoAlta, string>>;

export interface FiltrosDirectorio {
  readonly busqueda: string;
  readonly estatus: Estatus | '';
  readonly direccion: DireccionId | '';
  readonly sede: Sede | '';
  readonly denominacion: Denominacion | '';
}
