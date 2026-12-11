/**
 * Implementación local del servicio de colaboradores.
 * Genera una plantilla sintética (nombres, CURP y RFC inventados con formato válido) y guarda
 * las altas en el navegador. Se reemplaza por el API sin tocar la interfaz.
 */
import { DOCUMENTOS, PUESTOS, RAIZ_ORGANIGRAMA, aplicarEstructura, type Denominacion, type DireccionId, type Estructura, type Sede } from '../../modulos/colaboradores/catalogos';
import { ocupantesPorPuesto } from '../../modulos/colaboradores/reglasOrganigrama';
import { erroresBorrador, reubicaciones } from '../../modulos/colaboradores/reglasEstructura';
import { sumarDias } from '../../modulos/colaboradores/comisiones';
import {
  aplicarMovimiento,
  motivoNoAplica,
  ordenarBitacora,
  puedeAplicar,
  registroMovimiento,
  validarMovimiento,
  type CapturaMovimiento,
  type Movimiento,
  type TipoRegistro,
} from '../../modulos/colaboradores/reglasMovimientos';
import { fechaCorta } from '../../utilidades/formato';
import { colaboradorDesdeAlta, hoyIso, normalizar, validarPaso } from '../../modulos/colaboradores/reglas';
import type { Colaborador, FormularioAlta } from '../../modulos/colaboradores/tipos';
import type { ResultadoAlta, ResultadoEstructura, ResultadoMovimiento, ServicioColaboradores } from '../contratos';
import { escribirJson, leerJson } from './almacen';

const CLAVE_ALTAS = 'cgofp.colaboradores.altas';
/** Versión vigente de cada colaborador modificado por un movimiento (id → colaborador). */
const CLAVE_CAMBIOS = 'cgofp.colaboradores.cambios';
/** Movimientos registrados en este navegador (más reciente primero). */
const CLAVE_MOVIMIENTOS = 'cgofp.colaboradores.bitacora';
/** Estructura orgánica editada (si no existe, rige la del catálogo). */
const CLAVE_ESTRUCTURA = 'cgofp.organigrama.estructura';

type Spec =
  | [puesto: string, plaza: string, sede: Sede, estatus: 'act' | 'baja', genero: 'F' | 'M', reportaA?: 'A1' | 'A2']
  | [puesto: null, puestoOrigen: string, sede: Sede, estatus: 'com', genero: 'F' | 'M', coordinacion: string, direccion: DireccionId, denominacion: Denominacion];

const SPEC: Spec[] = [
  ['cg', '', 'Mérida', 'act', 'M'], ['dgrt_dir', '', 'Mérida', 'act', 'F'], ['g13', '', 'Cancún', 'act', 'M'],
  ['s131', 'A1', 'Cancún', 'act', 'M'], ['s131', 'A2', 'Mérida', 'act', 'F'],
  ['p_maq', 'A1', 'Cancún', 'act', 'M', 'A1'], ['p_maq', 'A2', 'Mérida', 'act', 'M', 'A2'], ['p_maq', 'A3', 'Palenque', 'baja', 'M', 'A1'],
  ['p_maq', 'A4', 'Chetumal', 'act', 'F', 'A2'], ['p_maq', 'A5', 'S.F. Campeche', 'act', 'M', 'A1'], ['p_maq', 'A6', 'Cancún', 'act', 'M', 'A2'],
  ['p_atp', 'A1', 'Cancún', 'act', 'F'], ['p_atp', 'A2', 'Mérida', 'act', 'F'], ['p_atp', 'A3', 'Palenque', 'act', 'M'], ['p_atp', 'A4', 'Chetumal', 'act', 'F'],
  ['p_rev', '', 'Palenque', 'act', 'M'], ['p_seg', '', 'S.F. Campeche', 'act', 'M'], ['s112', '', 'Mérida', 'act', 'F'],
  ['dppo_dir', '', 'Mérida', 'act', 'M'], ['p_epl', 'A1', 'Mérida', 'act', 'F'], ['p_epl', 'A2', 'Mérida', 'act', 'M'], ['p_int', '', 'Mérida', 'act', 'F'],
  ['p_log', '', 'Cancún', 'baja', 'M'], ['p_spr', '', 'S.F. Campeche', 'act', 'M'],
  ['dgo_dir', '', 'Mérida', 'act', 'F'], ['p_mon', '', 'Cancún', 'act', 'F'], ['p_val', '', 'Mérida', 'act', 'M'], ['p_rin', '', 'S.F. Campeche', 'act', 'F'],
  ['p_com', '', 'Chetumal', 'act', 'M'], ['s321', '', 'Mérida', 'baja', 'M'],
  [null, 'Operador de Tren de Pasajeros', 'Cancún', 'com', 'M', 'CGOFC', 'dgrt', 'Maquinista'],
  [null, 'Supervisor de Servicio a Bordo', 'Mérida', 'com', 'F', 'CGOFC', 'dgrt', 'SAB'],
  [null, 'Inspector de Seguridad Ferroviaria', 'Palenque', 'com', 'M', 'CGSyCF', 'dgrt', 'Inspector'],
  [null, 'Técnico de Mantenimiento de Material Rodante', 'S.F. Campeche', 'com', 'M', 'CGMEF', 'dgrt', 'Inspector'],
  [null, 'Analista de Sistemas de Despacho', 'Mérida', 'com', 'F', 'CGTIC', 'dgo', 'CGO'],
  [null, 'Analista de Capital Humano', 'Mérida', 'com', 'F', 'CGRH', 'cg', 'Admin'],
];

const NOMBRES_F = ['María Fernanda', 'Ana Laura', 'Guadalupe', 'Karla Patricia', 'Daniela', 'Rosa Isela', 'Itzel', 'Mariana', 'Sofía', 'Leticia', 'Wendy', 'Gabriela'];
const NOMBRES_M = ['José Luis', 'Juan Carlos', 'Miguel Ángel', 'Luis Alberto', 'Jorge', 'Eduardo', 'Fernando', 'Óscar', 'Raúl', 'Alejandro', 'Víctor Hugo', 'Héctor', 'Jesús', 'Gabriel', 'Arturo', 'Rodrigo'];
const APELLIDOS = ['Pech', 'Canul', 'Chan', 'May', 'Ek', 'Hernández', 'López', 'García', 'Martínez', 'Cauich', 'Dzul', 'Uc', 'Pérez', 'Sánchez', 'Ramírez', 'Cruz', 'Gómez', 'Tun', 'Poot', 'Balam', 'Novelo', 'Sosa'];
const ESTADOS = ['YN', 'QR', 'CC', 'CS', 'DF', 'TC', 'VZ'];
const CONSONANTES = 'BCDFGHJKLMNPRSTVZ';
const HOMOCLAVE = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';

/** Plantilla sintética determinista (misma semilla → mismas personas). */
export function generarPlantilla(semilla = 4242): Colaborador[] {
  let s = semilla;
  const azar = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const elegir = <T,>(a: readonly T[]): T => a[Math.floor(azar() * a.length)] as T;
  const p2 = (n: number) => String(n).padStart(2, '0');
  const letras = (t: string) => normalizar(t).toUpperCase().replace(/[^A-Z]/g, '');

  return SPEC.map((sp, i): Colaborador => {
    const genero = sp[4];
    const nombre = elegir(genero === 'F' ? NOMBRES_F : NOMBRES_M);
    const ap = elegir(APELLIDOS);
    const am = elegir(APELLIDOS);
    const y = 1972 + Math.floor(azar() * 28), m = 1 + Math.floor(azar() * 12), d = 1 + Math.floor(azar() * 28);
    const fechaNacimiento = `${y}-${p2(m)}-${p2(d)}`;
    const fechaIngreso = `${2023 + Math.floor(azar() * 3)}-${p2(1 + Math.floor(azar() * 12))}-${p2(1 + Math.floor(azar() * 28))}`;
    const L = letras(ap), L2 = letras(am), Ln = letras(nombre);
    const vocal = L.slice(1).match(/[AEIOU]/)?.[0] ?? 'X';
    const base = `${L.charAt(0)}${vocal}${L2.charAt(0)}${Ln.charAt(0)}${String(y).slice(2)}${p2(m)}${p2(d)}`;
    const curp = `${base}${genero === 'F' ? 'M' : 'H'}${elegir(ESTADOS)}${elegir([...CONSONANTES])}${elegir([...CONSONANTES])}${elegir([...CONSONANTES])}A${Math.floor(azar() * 10)}`;
    const rfc = `${base}${elegir([...HOMOCLAVE])}${elegir([...HOMOCLAVE])}${Math.floor(azar() * 10)}`;
    const documentos = Object.fromEntries(
      DOCUMENTOS.map((doc) => [doc.id, azar() < 0.68 ? `${doc.id}_${Ln.toLowerCase().slice(0, 6)}.pdf` : '']),
    ) as Colaborador['documentos'];
    const telefono = `${elegir(['999', '998', '981', '916', '983'])}${1000000 + Math.floor(azar() * 8999999)}`;
    const correo = `${normalizar(nombre.split(' ')[0] ?? nombre)}.${normalizar(ap)}@cgofp.gob.mx`;
    const militar = azar() < 0.18;

    const comun = {
      id: `c${i}`, numero: String(10214 + i * 37 + Math.floor(azar() * 30)), nombre, apellidoPaterno: ap, apellidoMaterno: am,
      genero, fechaNacimiento, curp, rfc, telefono, correo, fechaIngreso,
      tipoPersonal: militar ? ('Militar' as const) : ('Civil' as const),
      sede: sp[2], foto: '', documentos, comision: null,
    };

    let parcial: Omit<Colaborador, 'grado' | 'escalon' | 'matricula'>;
    let mando = false;
    if (sp[0] === null) {
      parcial = {
        ...comun, contrato: azar() < 0.7 ? 'Estructural' : 'Eventual', nivel: elegir(['P22', 'P31', '10'] as const),
        coordinacion: sp[5], denominacion: sp[7], direccion: sp[6], puesto: '', plaza: '', reportaA: '', puestoOrigen: sp[1],
        estatus: 'com', fechaBaja: '', motivoBaja: '',
      };
    } else {
      const pu = PUESTOS[sp[0]];
      if (!pu) throw new Error(`Puesto desconocido en la plantilla: ${sp[0]}`);
      mando = pu.nivel < 3;
      parcial = {
        ...comun,
        contrato: mando || azar() < 0.7 ? 'Estructural' : 'Eventual',
        nivel: pu.nivel === 0 ? 'K22' : pu.nivel === 1 ? 'M33' : pu.nivel === 2 ? 'N33' : elegir(['O33', 'P21', 'P22', 'P23', 'P31', 'P33', '9', '10', '11'] as const),
        coordinacion: 'CGOFP', denominacion: pu.denominacion, direccion: pu.direccion, puesto: pu.clave, plaza: sp[1],
        reportaA: sp[5] ?? '', puestoOrigen: '', estatus: sp[3],
        fechaBaja: sp[3] === 'baja' ? `2026-${p2(3 + Math.floor(azar() * 8))}-${p2(1 + Math.floor(azar() * 28))}` : '',
        motivoBaja: sp[3] === 'baja' ? (['Renuncia voluntaria', 'Término de contrato', 'Jubilación'][i % 3] ?? '') : '',
      };
    }
    if (militar) {
      return {
        ...parcial,
        grado: mando ? elegir(['Coronel', 'Teniente Coronel', 'Mayor', 'Capitán Primero']) : elegir(['Capitán Segundo', 'Teniente', 'Subteniente', 'Sargento Primero', 'Sargento Segundo', 'Cabo']),
        escalon: elegir(['1/O. ELN. 2024', '2/O. ELN. 2024', '3/O. ELN. 2024', '4/O. ELN. 2024', '5/O. ELN. 2025', '6/O. ELN. 2025']),
        matricula: `${'ABCDEF'.charAt(Math.floor(azar() * 6))}-${1000000 + Math.floor(azar() * 8999999)}`,
      };
    }
    let grado = mando ? elegir(['Lic.', 'Ing.', 'Mtro.', 'Dr.']) : elegir(['C.', 'T.S.U.', 'Lic.', 'Ing.', 'Lic.']);
    if (genero === 'F') grado = ({ 'Mtro.': 'Mtra.', 'Dr.': 'Dra.' } as Record<string, string>)[grado] ?? grado;
    return { ...parcial, grado, escalon: '', matricula: '' };
  });
}

/**
 * Comisiones sintéticas con fechas relativas a hoy, para que siempre haya vigentes, por vencer,
 * vencidas y concluidas. Recibidos: los 6 externos. Enviados: 6 personas propias.
 */
export function sembrarComisiones(lista: readonly Colaborador[], hoy: string): Colaborador[] {
  let folio = 118;
  const oficio = () => `OF-CGOFP/2026/${folio++}`;
  const RECIBIDAS: [number, number][] = [[-300, 65], [-210, 18], [-150, 200], [-400, -6], [-90, 120], [-30, 335]];
  const ENVIADAS: [puesto: string, plaza: string, destino: string, inicio: number, fin: number, conclusion: number | null][] = [
    ['p_atp', 'A3', 'CGOFC', -120, 60, null], ['p_rev', '', 'CGMEF', -60, 25, null], ['p_int', '', 'CGTIC', -200, -3, null],
    ['p_spr', '', 'CGSyCF', -20, 160, null], ['p_epl', 'A2', 'CGF', -260, -30, -40], ['p_com', '', 'CGRH', -400, -90, -100],
  ];
  let r = 0;
  const conRecibidas = lista.map((c): Colaborador => {
    if (c.estatus !== 'com') return c;
    const [i, f] = RECIBIDAS[r++ % RECIBIDAS.length] ?? [0, 30];
    return { ...c, comision: { sentido: 'recibida', coordinacion: c.coordinacion, inicio: sumarDias(hoy, i), fin: sumarDias(hoy, f), oficio: oficio(), motivo: '', conclusion: '' } };
  });
  return conRecibidas.map((c) => {
    const e = ENVIADAS.find(([pu, pl]) => c.puesto === pu && c.plaza === pl && c.estatus === 'act');
    if (!e) return c;
    const [, , destino, i, f, k] = e;
    return {
      ...c,
      comision: { sentido: 'enviada', coordinacion: destino, inicio: sumarDias(hoy, i), fin: sumarDias(hoy, f), oficio: oficio(), motivo: 'Apoyo operativo', conclusion: k === null ? '' : sumarDias(hoy, k) },
    };
  });
}

/** Historial sintético coherente con la plantilla: bajas, comisiones y algunos cambios recientes. */
export function sembrarBitacora(lista: readonly Colaborador[], hoy: string, usuario: string): Movimiento[] {
  const r: Movimiento[] = [];
  const add = (tipo: TipoRegistro, c: Colaborador, detalle: string, fecha: string, hora: string) =>
    r.push({ id: `s${r.length}`, tipo, colaboradorId: c.id, detalle, fecha, hora, usuario });
  lista.forEach((c, i) => {
    const hh = (h: number) => `${String(h).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}`;
    if (c.estatus === 'baja') add('baja', c, `Baja · ${c.motivoBaja} · efectiva el ${fechaCorta(c.fechaBaja)}`, c.fechaBaja, hh(9));
    const com = c.comision;
    if (com?.sentido === 'enviada') {
      add('com', c, `Enviado a ${com.coordinacion} del ${fechaCorta(com.inicio)} al ${fechaCorta(com.fin)} · ${com.oficio}`, com.inicio, hh(11));
      if (com.conclusion) add('concl', c, `Concluyó su comisión en ${com.coordinacion} · regresó a su plaza`, com.conclusion, hh(17));
    }
    if (com?.sentido === 'recibida') add('com', c, `Comisión recibida de ${c.coordinacion} · vigente hasta el ${fechaCorta(com.fin)}`, com.inicio, hh(10));
  });
  const primero = (f: (c: Colaborador) => boolean) => lista.find((c) => c.estatus === 'act' && f(c));
  const a = primero((c) => c.sede === 'Cancún' && c.puesto === 'p_maq');
  if (a) add('pue', a, 'Sede: Mérida → Cancún · Reasignación operativa', sumarDias(hoy, -12), '13:05');
  const b = primero((c) => c.puesto === 'p_val');
  if (b) add('edit', b, 'Actualizó teléfono y correo electrónico', sumarDias(hoy, -3), '16:40');
  const d = primero((c) => c.puesto === 'p_mon');
  if (d) add('edit', d, 'Adjuntó Comprobante de Domicilio al expediente', sumarDias(hoy, -1), '12:18');
  return ordenarBitacora(r);
}

/** Usuario con el que se firman los movimientos de la bitácora. */
export type UsuarioActual = () => string;

export function crearColaboradoresLocal(usuarioActual: UsuarioActual = () => 'Sistema', ahora: () => Date = () => new Date()): ServicioColaboradores {
  aplicarEstructura(leerJson<Estructura>('local', CLAVE_ESTRUCTURA));
  const hoy = hoyIso(ahora());
  const base = sembrarComisiones(generarPlantilla(), hoy);
  const bitacoraBase = sembrarBitacora(base, hoy, 'Elena Ruiz');

  function todos(): Colaborador[] {
    const cambios = leerJson<Record<string, Colaborador>>('local', CLAVE_CAMBIOS) ?? {};
    return [...(leerJson<Colaborador[]>('local', CLAVE_ALTAS) ?? []), ...base].map((c) => cambios[c.id] ?? c);
  }

  function registrarEnBitacora(c: Colaborador, tipo: TipoRegistro, detalle: string): Movimiento {
    const ts = ahora();
    const p2 = (n: number) => String(n).padStart(2, '0');
    const m: Movimiento = { id: `m${ts.getTime()}`, tipo, colaboradorId: c.id, detalle, fecha: hoyIso(ts), hora: `${p2(ts.getHours())}:${p2(ts.getMinutes())}`, usuario: usuarioActual() };
    escribirJson('local', CLAVE_MOVIMIENTOS, [m, ...(leerJson<Movimiento[]>('local', CLAVE_MOVIMIENTOS) ?? [])]);
    return m;
  }

  return {
    async listar() {
      return todos();
    },
    async registrar(alta: FormularioAlta): Promise<ResultadoAlta> {
      const actuales = todos();
      const ts = ahora();
      for (let paso = 0; paso < 3; paso++) {
        const errores = Object.values(validarPaso(paso, alta, actuales, ts));
        if (errores.length) return { ok: false, mensaje: errores[0] ?? 'Revisa la captura.' };
      }
      const nuevo = colaboradorDesdeAlta(alta, `n${ts.getTime()}`);
      escribirJson('local', CLAVE_ALTAS, [nuevo, ...(leerJson<Colaborador[]>('local', CLAVE_ALTAS) ?? [])]);
      registrarEnBitacora(nuevo, 'alta', `Alta en el directorio · ${nuevo.coordinacion === 'CGOFP' ? 'Personal Propio' : `Comisionado de ${nuevo.coordinacion}`}`);
      return { ok: true, colaborador: nuevo };
    },
    async aplicarMovimiento(id: string, movimiento: CapturaMovimiento): Promise<ResultadoMovimiento> {
      const actuales = todos();
      const c = actuales.find((x) => x.id === id);
      if (!c) return { ok: false, mensaje: 'No se encontró al colaborador.' };
      if (!puedeAplicar(movimiento.tipo, c)) return { ok: false, mensaje: motivoNoAplica(c) || 'Este movimiento ya no aplica.' };
      const errores = Object.values(validarMovimiento(c, movimiento, actuales));
      if (errores.length) return { ok: false, mensaje: errores[0] ?? 'Revisa la captura.' };
      const nuevo = aplicarMovimiento(c, movimiento);
      const { tipo, detalle } = registroMovimiento(c, movimiento);
      const cambios = leerJson<Record<string, Colaborador>>('local', CLAVE_CAMBIOS) ?? {};
      escribirJson('local', CLAVE_CAMBIOS, { ...cambios, [c.id]: nuevo });
      return { ok: true, colaborador: nuevo, movimiento: registrarEnBitacora(nuevo, tipo, detalle) };
    },
    async listarMovimientos() {
      return ordenarBitacora([...(leerJson<Movimiento[]>('local', CLAVE_MOVIMIENTOS) ?? []), ...bitacoraBase]);
    },
    async guardarEstructura(estructura: Estructura): Promise<ResultadoEstructura> {
      const enlazada = Object.values(estructura).every((n) => (n.id === RAIZ_ORGANIGRAMA ? !n.padre : estructura[n.padre]?.hijos.includes(n.id)));
      if (!estructura[RAIZ_ORGANIGRAMA] || !enlazada) return { ok: false, mensaje: 'La estructura no es válida: cada elemento debe depender de su unidad superior.' };
      const error = Object.values(erroresBorrador(estructura))[0];
      if (error) return { ok: false, mensaje: error };
      const actuales = todos();
      const movidos = reubicaciones(actuales, estructura, ocupantesPorPuesto(actuales));
      escribirJson('local', CLAVE_ESTRUCTURA, estructura);
      aplicarEstructura(estructura);
      if (movidos.length) {
        const cambios = leerJson<Record<string, Colaborador>>('local', CLAVE_CAMBIOS) ?? {};
        escribirJson('local', CLAVE_CAMBIOS, { ...cambios, ...Object.fromEntries(movidos.map((c) => [c.id, c])) });
      }
      return { ok: true, colaboradores: todos() };
    },
  };
}
