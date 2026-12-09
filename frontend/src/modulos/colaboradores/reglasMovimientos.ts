/**
 * Reglas de Movimientos: información personal, puesto y adscripción, comisión y baja,
 * más la bitácora de negocio (personal.movimiento). Funciones puras.
 */
import { fechaCorta } from '../../utilidades/formato';
import { COORDINACION_PROPIA, DOCUMENTOS, PUESTOS, direccion, type DireccionId, type DocumentoId, type Sede } from './catalogos';
import {
  AVISO_COMISION,
  aplicarComision,
  cambiosComision,
  capturaInicial as capturaComision,
  comisionEnCurso,
  detalleComision,
  diasEntre,
  modosDisponibles,
  motivoNoGestionable,
  validarComision,
  type Cambio,
  type CapturaComision,
  type ModoComision,
} from './comisiones';
import { etiquetaEstatus, infoPlaza, nombreCompleto, normalizar, type InfoPlaza } from './reglas';
import type { Colaborador, Subgerente } from './tipos';

/* ---------- Tipos ---------- */

export type TipoMovimiento = 'edit' | 'pue' | 'com' | 'baja';
/** Tipos registrados en la bitácora («concl» es la conclusión de una comisión). */
export type TipoRegistro = 'alta' | TipoMovimiento | 'concl';

export interface CapturaInformacion {
  telefono: string;
  correo: string;
  grado: string;
  escalon: string;
  matricula: string;
  documentos: Record<DocumentoId, string>;
}

export interface CapturaPuesto {
  direccion: DireccionId | '';
  puesto: string;
  plaza: string;
  reportaA: Subgerente | '';
  puestoOrigen: string;
  sede: Sede | '';
  fecha: string;
  motivo: string;
}

export interface CapturaBaja {
  motivo: string;
  fecha: string;
  observaciones: string;
}

export type CapturaMovimiento =
  | { readonly tipo: 'edit'; readonly datos: CapturaInformacion }
  | { readonly tipo: 'pue'; readonly datos: CapturaPuesto }
  | { readonly tipo: 'com'; readonly datos: CapturaComision }
  | { readonly tipo: 'baja'; readonly datos: CapturaBaja };

/** Errores por campo; la clave «_» es un error general del movimiento. */
export type ErroresMovimiento = Readonly<Record<string, string>>;

export const MOTIVOS_PUESTO = ['Promoción', 'Reasignación operativa', 'Reestructura organizacional', 'Permuta', 'Otro'] as const;
export const MOTIVOS_BAJA = ['Renuncia voluntaria', 'Término de contrato', 'Rescisión de la relación laboral', 'Jubilación', 'Defunción', 'Otro'] as const;

export const TITULO_MOVIMIENTO: Readonly<Record<TipoMovimiento, { titulo: string; antetitulo: string }>> = {
  edit: { titulo: 'Información personal', antetitulo: 'Editar' },
  pue: { titulo: 'Puesto, adscripción y plaza', antetitulo: 'Cambio de' },
  com: { titulo: 'Comisión', antetitulo: 'Gestionar' },
  baja: { titulo: 'Dar de baja', antetitulo: 'Movimiento crítico' },
};

export const ETIQUETA_REGISTRO: Readonly<Record<TipoRegistro, string>> = {
  alta: 'Alta',
  edit: 'Información personal',
  pue: 'Puesto y adscripción',
  com: 'Comisión',
  concl: 'Conclusión de comisión',
  baja: 'Baja',
};

/** Grupo de filtro de la bitácora: la conclusión cuenta como comisión. */
export function grupoRegistro(t: TipoRegistro): Exclude<TipoRegistro, 'concl'> {
  return t === 'concl' ? 'com' : t;
}

/* ---------- Aplicabilidad ---------- */

export function puedeAplicar(tipo: TipoMovimiento, c: Colaborador): boolean {
  if (c.estatus === 'baja' || c.estatus === 'fin') return false;
  return tipo !== 'com' || modosDisponibles(c).length > 0;
}

export function motivoNoAplica(c: Colaborador): string {
  return motivoNoGestionable(c);
}

/** Pista bajo cada acción cuando hay colaborador en foco. */
export function notaAccion(tipo: TipoMovimiento, c: Colaborador): string {
  if (!puedeAplicar(tipo, c)) return motivoNoAplica(c);
  const propio = c.coordinacion === COORDINACION_PROPIA;
  if (tipo === 'com') {
    const enCurso = comisionEnCurso(c);
    if (propio) return enCurso ? `Comisión activa en ${enCurso.coordinacion}: prorrógala o conclúyela.` : 'Personal propio: puedes enviarlo a otra coordinación.';
    return enCurso ? `Comisionado de ${c.coordinacion}: prorroga o concluye.` : 'Registra la vigencia de su comisión.';
  }
  if (tipo === 'pue' && !propio) return 'Personal externo: cambia dirección, sede y puesto de origen.';
  return `Listo para ${c.nombre.split(' ')[0]} ${c.apellidoPaterno}.`;
}

/* ---------- Captura inicial ---------- */

export function capturaInicial(tipo: TipoMovimiento, c: Colaborador, hoy: string, modoComision?: ModoComision): CapturaMovimiento {
  switch (tipo) {
    case 'edit':
      return { tipo, datos: { telefono: c.telefono, correo: c.correo, grado: c.grado, escalon: c.escalon, matricula: c.matricula, documentos: { ...c.documentos } } };
    case 'pue':
      return {
        tipo,
        datos: { direccion: c.direccion, puesto: c.puesto, plaza: c.plaza, reportaA: c.reportaA, puestoOrigen: c.puestoOrigen, sede: c.sede, fecha: hoy, motivo: '' },
      };
    case 'com':
      return { tipo, datos: capturaComision(c, hoy, modoComision) };
    case 'baja':
      return { tipo, datos: { motivo: '', fecha: hoy, observaciones: '' } };
  }
}

/* ---------- Puesto: plazas sin contar a la propia persona ---------- */

/** Ocupación del puesto sin contar al colaborador que se mueve (su plaza actual cuenta como suya). */
export function plazaParaMovimiento(clave: string, c: Colaborador, colaboradores: readonly Colaborador[]): InfoPlaza | null {
  return infoPlaza(
    clave,
    colaboradores.filter((x) => x.id !== c.id),
  );
}

/** Cambio de un campo del puesto con sus efectos: dirección limpia el puesto; el puesto propone plaza. */
export function cambiarPuesto<K extends keyof CapturaPuesto>(
  d: CapturaPuesto,
  campo: K,
  valor: CapturaPuesto[K],
  c: Colaborador,
  colaboradores: readonly Colaborador[],
): CapturaPuesto {
  const n = { ...d, [campo]: valor };
  if (campo === 'direccion' && c.coordinacion === COORDINACION_PROPIA) {
    n.puesto = '';
    n.plaza = '';
    n.reportaA = '';
  }
  if (campo === 'puesto') {
    const mismo = valor === c.puesto;
    n.plaza = '';
    n.reportaA = mismo ? c.reportaA : '';
    const info = plazaParaMovimiento(String(valor), c, colaboradores);
    if (info && !info.unica) n.plaza = mismo && c.plaza ? c.plaza : (info.opciones.find((o) => !info.ocupadas[o]) ?? '');
  }
  return n;
}

/* ---------- Validación ---------- */

const PATRON_CORREO = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;

export function validarMovimiento(c: Colaborador, m: CapturaMovimiento, colaboradores: readonly Colaborador[]): ErroresMovimiento {
  const e: Record<string, string> = {};
  if (m.tipo === 'edit') {
    const f = m.datos;
    if (!/^\d{10}$/.test(f.telefono)) e.telefono = 'El teléfono debe tener 10 dígitos.';
    if (!PATRON_CORREO.test(f.correo)) e.correo = 'Revisa el formato del correo.';
    if (!f.grado) e.grado = 'Selecciona el grado.';
    if (c.tipoPersonal === 'Militar') {
      if (f.escalon.trim().length < 4) e.escalon = 'Escribe el escalón (ej. 3/O. ELN. 2024).';
      if (f.matricula.replace(/[^A-Z0-9]/g, '').length < 6) e.matricula = 'La matrícula debe tener al menos 6 caracteres.';
    }
    if (!Object.keys(e).length && !cambiosMovimiento(c, m).length) e._ = 'No hay cambios que aplicar todavía.';
  }
  if (m.tipo === 'pue') {
    const f = m.datos;
    if (!f.direccion) e.direccion = 'Elige la dirección.';
    if (c.coordinacion === COORDINACION_PROPIA) {
      const info = f.puesto ? plazaParaMovimiento(f.puesto, c, colaboradores) : null;
      if (!info) e.puesto = 'Selecciona el puesto en el organigrama.';
      else {
        if (info.unica && info.ocupadaPor) e.puesto = `La plaza única de este puesto está ocupada por ${info.ocupadaPor}.`;
        if (!info.unica && !f.plaza) e.plaza = 'Elige el identificador de plaza.';
        else if (!info.unica && info.ocupadas[f.plaza]) e.plaza = `La plaza ${f.plaza} está ocupada por ${info.ocupadas[f.plaza]}.`;
        if (info.puesto.tipo === 'q' && !f.reportaA) e.reportaA = 'Indica a qué Subgerente reporta (A1 o A2).';
      }
    } else if (f.puestoOrigen.trim().length < 3) e.puestoOrigen = 'Escribe el puesto de origen.';
    if (!f.sede) e.sede = 'Elige la sede.';
    if (!f.fecha) e.fecha = 'Indica la fecha efectiva.';
    if (!f.motivo) e.motivo = 'Selecciona el motivo.';
    if (!Object.keys(e).length && !cambiosMovimiento(c, m).length) e._ = 'Elige al menos un cambio de dirección, puesto, plaza o sede.';
  }
  if (m.tipo === 'com') Object.assign(e, validarComision(c, m.datos));
  if (m.tipo === 'baja') {
    const f = m.datos;
    if (!f.motivo) e.motivo = 'Selecciona el motivo de la baja.';
    if (!f.fecha) e.fecha = 'Indica la fecha efectiva.';
    else if (c.fechaIngreso && f.fecha < c.fechaIngreso) e.fecha = `No puede ser anterior al ingreso (${fechaCorta(c.fechaIngreso)}).`;
  }
  return e;
}

/* ---------- Aplicación ---------- */

/** Colaborador con el movimiento aplicado. Supone que la captura ya pasó la validación. */
export function aplicarMovimiento(c: Colaborador, m: CapturaMovimiento): Colaborador {
  switch (m.tipo) {
    case 'edit': {
      const f = m.datos;
      const militar = c.tipoPersonal === 'Militar';
      return { ...c, telefono: f.telefono, correo: f.correo, grado: f.grado, escalon: militar ? f.escalon.trim() : c.escalon, matricula: militar ? f.matricula : c.matricula, documentos: { ...f.documentos } };
    }
    case 'pue': {
      const f = m.datos;
      const base = { ...c, direccion: f.direccion || c.direccion, sede: f.sede || c.sede };
      if (c.coordinacion !== COORDINACION_PROPIA) return { ...base, puestoOrigen: f.puestoOrigen.trim() };
      const p = PUESTOS[f.puesto];
      return { ...base, puesto: f.puesto, plaza: p?.tipo === 'u' ? '' : f.plaza, reportaA: p?.tipo === 'q' ? f.reportaA : '' };
    }
    case 'com':
      return aplicarComision(c, m.datos);
    case 'baja': {
      const f = m.datos;
      const com = comisionEnCurso(c);
      return { ...c, estatus: 'baja', fechaBaja: f.fecha, motivoBaja: f.motivo, comision: com ? { ...com, conclusion: f.fecha } : c.comision };
    }
  }
}

const textoPlaza = (clave: string, plaza: string) => {
  const p = PUESTOS[clave];
  return p ? (p.tipo === 'u' ? 'Plaza única' : plaza) : '';
};

/** Antes → después para la confirmación. */
export function cambiosMovimiento(c: Colaborador, m: CapturaMovimiento): Cambio[] {
  if (m.tipo === 'com') return cambiosComision(c, m.datos);
  const r: Cambio[] = [];
  const add = (etiqueta: string, antes: string, despues: string) => {
    if ((antes || '') !== (despues || '')) r.push({ etiqueta, antes: antes || '—', despues: despues || '—' });
  };
  if (m.tipo === 'edit') {
    const f = m.datos;
    const militar = c.tipoPersonal === 'Militar';
    add('Teléfono', c.telefono, f.telefono);
    add('Correo', c.correo, f.correo);
    add(militar ? 'Grado' : 'Grado académico', c.grado, f.grado);
    if (militar) {
      add('Escalón', c.escalon, f.escalon.trim());
      add('Matrícula militar', c.matricula, f.matricula);
    }
    for (const d of DOCUMENTOS) {
      const a = c.documentos[d.id], b = f.documentos[d.id];
      if (a !== b) r.push({ etiqueta: d.nombre, antes: a || 'Pendiente', despues: b || 'Pendiente' });
    }
  }
  if (m.tipo === 'pue') {
    const f = m.datos;
    add('Dirección', direccion(c.direccion).corto, f.direccion ? direccion(f.direccion).corto : '');
    if (c.coordinacion === COORDINACION_PROPIA) {
      add('Puesto', PUESTOS[c.puesto]?.nombre ?? '', PUESTOS[f.puesto]?.nombre ?? '');
      add('Plaza', textoPlaza(c.puesto, c.plaza), textoPlaza(f.puesto, f.plaza));
      const q = PUESTOS[f.puesto]?.tipo === 'q';
      add('Reporta a', c.reportaA ? `Subgerente ${c.reportaA}` : '', q && f.reportaA ? `Subgerente ${f.reportaA}` : '');
    } else add('Puesto de origen', c.puestoOrigen, f.puestoOrigen.trim());
    add('Sede', c.sede, f.sede);
  }
  if (m.tipo === 'baja') {
    const f = m.datos;
    const p = PUESTOS[c.puesto];
    add('Estatus', etiquetaEstatus(c), 'Baja');
    add('Motivo', '', f.motivo);
    add('Fecha efectiva', '', fechaCorta(f.fecha));
    if (p) add('Plaza', `${p.tipo === 'u' ? 'Plaza única' : `Plaza ${c.plaza}`} · ocupada`, 'Vacante en el organigrama');
    if (comisionEnCurso(c)) add('Comisión', 'Activa', 'Concluida con la baja');
  }
  return r;
}

/** Consecuencias de la baja que se muestran antes de confirmar. */
export function consecuenciasBaja(c: Colaborador): string[] {
  const p = PUESTOS[c.puesto];
  return [
    'El estatus cambia a BAJA en el Directorio y en su expediente.',
    p
      ? p.tipo === 'u'
        ? `La plaza única de ${p.nombre} queda vacante en el organigrama.`
        : `La plaza ${c.plaza} de ${p.nombre} queda vacante en el organigrama.`
      : `Deja de contar como comisionado recibido de ${c.coordinacion}.`,
    comisionEnCurso(c) ? 'Su comisión activa se concluye con la misma fecha.' : 'Deja de contar en los totales de personal activo.',
    'El movimiento queda en la bitácora con fecha, motivo y usuario.',
  ];
}

/** Tipo y detalle con que el movimiento entra en la bitácora. */
export function registroMovimiento(c: Colaborador, m: CapturaMovimiento): { tipo: TipoRegistro; detalle: string } {
  if (m.tipo === 'com') return { tipo: m.datos.modo === 'concluir' ? 'concl' : 'com', detalle: detalleComision(c, m.datos) };
  if (m.tipo === 'baja') {
    const obs = m.datos.observaciones.trim();
    return { tipo: 'baja', detalle: `Baja · ${m.datos.motivo} · efectiva el ${fechaCorta(m.datos.fecha)}${obs ? ` · ${obs}` : ''}` };
  }
  const cambios = cambiosMovimiento(c, m);
  if (m.tipo === 'edit') return { tipo: 'edit', detalle: `Actualizó ${cambios.map((x) => x.etiqueta.toLowerCase()).join(', ')}` };
  const resumen = cambios
    .slice(0, 2)
    .map((x) => `${x.etiqueta}: ${x.antes} → ${x.despues}`)
    .join(' · ');
  return { tipo: 'pue', detalle: `${resumen} · ${m.datos.motivo} · efectivo el ${fechaCorta(m.datos.fecha)}` };
}

const AVISO_MOVIMIENTO: Readonly<Record<Exclude<TipoMovimiento, 'com'>, string>> = {
  edit: 'Información personal actualizada',
  pue: 'Cambio de puesto y adscripción aplicado',
  baja: 'Baja aplicada',
};

/** Texto del aviso tras aplicar el movimiento. */
export function avisoMovimiento(m: CapturaMovimiento): string {
  return m.tipo === 'com' ? AVISO_COMISION[m.datos.modo] : AVISO_MOVIMIENTO[m.tipo];
}

/* ---------- Bitácora ---------- */

export interface Movimiento {
  readonly id: string;
  readonly tipo: TipoRegistro;
  readonly colaboradorId: string;
  readonly detalle: string;
  /** Fecha ISO del movimiento. */
  readonly fecha: string;
  /** HH:MM */
  readonly hora: string;
  readonly usuario: string;
}

export type GrupoRegistro = ReturnType<typeof grupoRegistro>;
export const GRUPOS_BITACORA: readonly { valor: GrupoRegistro | ''; etiqueta: string }[] = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'alta', etiqueta: 'Altas' },
  { valor: 'edit', etiqueta: 'Información' },
  { valor: 'pue', etiqueta: 'Puesto' },
  { valor: 'com', etiqueta: 'Comisiones' },
  { valor: 'baja', etiqueta: 'Bajas' },
];

export interface FiltrosBitacora {
  readonly tipo: GrupoRegistro | '';
  readonly busqueda: string;
  /** Si tiene valor, solo los movimientos de esa persona. */
  readonly colaboradorId: string;
}

export function ordenarBitacora(lista: readonly Movimiento[]): Movimiento[] {
  return [...lista].sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));
}

function coincideBitacora(m: Movimiento, f: FiltrosBitacora, porId: ReadonlyMap<string, Colaborador>): boolean {
  if (f.colaboradorId && m.colaboradorId !== f.colaboradorId) return false;
  const q = normalizar(f.busqueda.trim());
  if (!q) return true;
  const c = porId.get(m.colaboradorId);
  const pajar = normalizar([c ? nombreCompleto(c) : '', c?.numero, m.detalle, ETIQUETA_REGISTRO[m.tipo]].join(' '));
  return q.split(/\s+/).every((w) => pajar.includes(w));
}

export function filtrarBitacora(lista: readonly Movimiento[], f: FiltrosBitacora, porId: ReadonlyMap<string, Colaborador>): Movimiento[] {
  return lista.filter((m) => (!f.tipo || grupoRegistro(m.tipo) === f.tipo) && coincideBitacora(m, f, porId));
}

export function conteoBitacora(lista: readonly Movimiento[], f: FiltrosBitacora, porId: ReadonlyMap<string, Colaborador>): Map<string, number> {
  const r = new Map<string, number>([['', 0]]);
  for (const m of lista) {
    if (!coincideBitacora(m, f, porId)) continue;
    r.set('', (r.get('') ?? 0) + 1);
    const g = grupoRegistro(m.tipo);
    r.set(g, (r.get(g) ?? 0) + 1);
  }
  return r;
}

/** Indicadores de los últimos 30 días. */
export function indicadoresBitacora(lista: readonly Movimiento[], hoy: string) {
  const mes = lista.filter((m) => diasEntre(m.fecha, hoy) <= 30);
  return [
    { etiqueta: 'Movimientos · 30 días', valor: mes.length },
    { etiqueta: 'Bajas', valor: mes.filter((m) => m.tipo === 'baja').length },
    { etiqueta: 'Comisiones', valor: mes.filter((m) => m.tipo === 'com' || m.tipo === 'concl').length },
    { etiqueta: 'Cambios de puesto', valor: mes.filter((m) => m.tipo === 'pue').length },
  ];
}
