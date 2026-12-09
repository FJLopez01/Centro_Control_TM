/**
 * Implementación local del servicio de colaboradores.
 * Genera una plantilla sintética (nombres, CURP y RFC inventados con formato válido) y guarda
 * las altas en el navegador. Se reemplaza por el API sin tocar la interfaz.
 */
import { DOCUMENTOS, PUESTOS, type Denominacion, type DireccionId, type Sede } from '../../modulos/colaboradores/catalogos';
import { colaboradorDesdeAlta, normalizar, validarPaso } from '../../modulos/colaboradores/reglas';
import type { Colaborador, FormularioAlta } from '../../modulos/colaboradores/tipos';
import type { ResultadoAlta, ServicioColaboradores } from '../contratos';
import { escribirJson, leerJson } from './almacen';

const CLAVE_ALTAS = 'cgofp.colaboradores.altas';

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
      sede: sp[2], foto: '', documentos,
    };

    let parcial: Omit<Colaborador, 'grado' | 'escalon' | 'matricula'>;
    let mando = false;
    if (sp[0] === null) {
      parcial = {
        ...comun, contrato: azar() < 0.7 ? 'Estructural' : 'Eventual', nivel: elegir(['P22', 'P31', '10'] as const),
        coordinacion: sp[5], denominacion: sp[7], direccion: sp[6], puesto: '', plaza: '', reportaA: '', puestoOrigen: sp[1],
        estatus: 'com', fechaBaja: '',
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

export function crearColaboradoresLocal(ahora: () => Date = () => new Date()): ServicioColaboradores {
  const base = generarPlantilla();

  function todos(): Colaborador[] {
    return [...(leerJson<Colaborador[]>('local', CLAVE_ALTAS) ?? []), ...base];
  }

  return {
    async listar() {
      return todos();
    },
    async registrar(alta: FormularioAlta): Promise<ResultadoAlta> {
      const actuales = todos();
      const hoy = ahora();
      for (let paso = 0; paso < 3; paso++) {
        const errores = Object.values(validarPaso(paso, alta, actuales, hoy));
        if (errores.length) return { ok: false, mensaje: errores[0] ?? 'Revisa la captura.' };
      }
      const nuevo = colaboradorDesdeAlta(alta, `n${hoy.getTime()}`);
      escribirJson('local', CLAVE_ALTAS, [nuevo, ...(leerJson<Colaborador[]>('local', CLAVE_ALTAS) ?? [])]);
      return { ok: true, colaborador: nuevo };
    },
  };
}

