import { hoyIso } from '../../modulos/colaboradores/reglas';
import type { Colaborador } from '../../modulos/colaboradores/tipos';
import {
  derecho,
  dia,
  finSemestre,
  inhabilesBase,
  inicioSemestre,
  iso,
  mapaInhabiles,
  plantillaVacaciones,
  seisMeses,
  semestre,
  sumarDias,
  tramo,
  type MapaInhabiles,
} from '../../modulos/vacaciones/reglas';
import { titular } from '../../modulos/vacaciones/reglasSolicitudes';
import {
  CANALES,
  type DiaInhabil,
  type EstadoSolicitud,
  type EventoSolicitud,
  type LicenciaMedica,
  type NuevoPeriodo,
  type PeriodoVacaciones,
  type ProgramaVacaciones,
  type SolicitudCambio,
} from '../../modulos/vacaciones/tipos';
import type { ServicioColaboradores, ServicioVacaciones } from '../contratos';
import { escribirJson, leerJson } from './almacen';

const CLAVE_SOLICITUDES = 'cgofp.vacaciones.solicitudes';
const CLAVE_PERIODOS = 'cgofp.vacaciones.periodos';
const CLAVE_INHABILES = 'cgofp.vacaciones.inhabiles';
/** Quién registra las solicitudes sembradas. */
const REGISTRO_SEMILLA = 'Enlace Administrativo de la CGOFP';
const MOTIVOS = [
  'Cambio de fecha por un compromiso familiar programado con anticipación.',
  'Atención de un trámite personal que solo puede realizarse en esas fechas.',
  'Ajuste para no coincidir con el cierre operativo de su área.',
  'Viaje familiar reprogramado por la aerolínea.',
];

/**
 * Programa sintético determinista para el año en curso y el siguiente. Datos de prueba:
 * el programa real llegará con la Carga masiva y el API; las licencias, del módulo Incidencias.
 */
export function sembrarProgramaVacaciones(lista: readonly Colaborador[], hoy: string, semilla = 4207): ProgramaVacaciones {
  let s = semilla;
  const azar = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const entero = (a: number, b: number) => a + Math.floor(azar() * (b - a + 1));
  const año = Number(hoy.slice(0, 4));
  const inhabiles = [...inhabilesBase(año), ...inhabilesBase(año + 1)];
  const m: MapaInhabiles = mapaInhabiles(inhabiles);
  const semestres = [`${año}-1`, `${año}-2`, `${año + 1}-1`, `${año + 1}-2`];

  const periodos: PeriodoVacaciones[] = [];
  /** Coloca un periodo si cabe en su semestre, después de los seis meses y sin pegarse a otro propio. */
  const colocar = (c: Colaborador, inicio: string, dias: number, ignorar = ''): readonly [string, string] | null => {
    const [a, b] = tramo(inicio, dias, m);
    if (semestre(a) !== semestre(b) || a < seisMeses(c.fechaIngreso)) return null;
    const x = dia(a), y = dia(b);
    const propios = periodos.filter((p) => p.colaborador === c.id && p.id !== ignorar).map((p) => tramo(p.inicio, p.dias, m));
    if (propios.some(([pa, pb]) => !(y < dia(pa) - 1 || x > dia(pb) + 1))) return null;
    return [a, b];
  };

  plantillaVacaciones(lista).forEach((c, i) => {
    semestres.forEach((k, j) => {
      // Una de cada cuatro personas aún no carga su programa del año siguiente.
      if (!derecho(c.fechaIngreso, k) || (j > 1 && i % 4 === 3)) return;
      const desde = Math.max(dia(seisMeses(c.fechaIngreso)), dia(inicioSemestre(k)));
      const hasta = dia(finSemestre(k)) - 16;
      if (desde > hasta) return;
      const plan = [[10], [10], [5, 5], [5, 5], [5]][entero(0, 4)] ?? [5];
      for (const dias of plan) {
        for (let t = 0; t < 16; t++) {
          const r = colocar(c, iso(entero(desde, hasta)), dias);
          if (r) {
            periodos.push({ id: `p${periodos.length}`, colaborador: c.id, inicio: r[0], dias, solicitud: '' });
            break;
          }
        }
      }
    });
  });

  // Licencias médicas: una sobre un periodo de las próximas semanas y otra del año siguiente.
  const licencias: LicenciaMedica[] = [];
  const licencia = (p: PeriodoVacaciones | undefined, antes: number, despues: number) => {
    if (!p) return;
    licencias.push({ id: `L${licencias.length}`, folio: `LM-${año}-${String(41 + licencias.length).padStart(4, '0')}`, colaborador: p.colaborador, inicio: sumarDias(p.inicio, -antes), fin: sumarDias(p.inicio, despues) });
  };
  const proximos = periodos.filter((p) => p.inicio > hoy && dia(p.inicio) - dia(hoy) <= 30);
  licencia(proximos[0], 3, 2);
  licencia(periodos.filter((p) => semestre(p.inicio) === `${año + 1}-2`)[2], 2, 3);
  const conLicencia = new Set(licencias.map((l) => l.colaborador));

  // Solicitudes de cambio dentro del mismo semestre; las firmadas ya movieron su periodo.
  const solicitudes: SolicitudCambio[] = [];
  const estados: EstadoSolicitud[] = ['pend', 'pend', 'pend', 'pend', 'apr', 'apr', 'apr', 'rec', 'rec', 'fir', 'fir', 'fir'];
  const candidatos = periodos.filter((p) => p.inicio > hoy && !conLicencia.has(p.colaborador));
  const usados = new Set<string>();
  for (const estado of estados) {
    for (let t = 0; t < 60; t++) {
      const p = candidatos[entero(0, candidatos.length - 1)];
      if (!p || usados.has(p.colaborador)) continue;
      const c = lista.find((x) => x.id === p.colaborador);
      const corrimiento = entero(7, 41) * (azar() < 0.5 ? -1 : 1);
      const r = c && colocar(c, sumarDias(p.inicio, corrimiento), p.dias, p.id);
      if (!r || r[0] <= hoy || semestre(r[0]) !== semestre(p.inicio)) continue;
      usados.add(p.colaborador);
      const folio = `SV-${año}-${String(131 + solicitudes.length).padStart(4, '0')}`;
      const fechaSolicitud = sumarDias(hoy, -entero(2, 12));
      const canal = CANALES[entero(0, CANALES.length - 1)] ?? 'Escrito firmado';
      const director = titular(c.direccion, lista), coordinacion = titular('cg', lista);
      const resuelta = estado === 'pend' ? '' : sumarDias(fechaSolicitud, 1);
      const firmada = estado === 'fir' ? sumarDias(fechaSolicitud, 2) : '';
      const historial: EventoSolicitud[] = [
        { texto: `Solicitud recibida · ${canal}`, fecha: fechaSolicitud },
        { texto: `Registrada por ${REGISTRO_SEMILLA} · turnada a ${director.nombre}`, fecha: fechaSolicitud },
      ];
      if (estado === 'rec') historial.push({ texto: `Rechazada por ${director.nombre} · ${director.cargo}`, fecha: resuelta });
      if (estado === 'apr' || estado === 'fir') historial.push({ texto: `Aprobada por ${director.nombre} · ${director.cargo}`, fecha: resuelta });
      if (estado === 'fir') historial.push({ texto: `Firmada por ${coordinacion.nombre} · cambio aplicado`, fecha: firmada });
      const [oi, of] = tramo(p.inicio, p.dias, m);
      solicitudes.push({
        id: `r${solicitudes.length}`, folio, colaborador: p.colaborador, periodo: p.id, inicio: r[0], fin: r[1], estado, fechaSolicitud,
        canal, motivo: MOTIVOS[entero(0, MOTIVOS.length - 1)] ?? '', registro: REGISTRO_SEMILLA, original: { inicio: oi, fin: of },
        resolvio: resuelta ? director.nombre : '', fechaResolucion: resuelta,
        motivoRechazo: estado === 'rec' ? 'Coincide con la cobertura mínima del área en esas fechas.' : '',
        firmo: firmada ? coordinacion.nombre : '', fechaFirma: firmada, historial,
      });
      if (estado === 'fir') periodos[periodos.indexOf(p)] = { ...p, inicio: r[0], solicitud: folio };
      break;
    }
  }

  return { periodos, solicitudes, inhabiles, licencias };
}

/** Aplica sobre la semilla las solicitudes registradas o resueltas en este navegador. */
function conCambios(base: ProgramaVacaciones): ProgramaVacaciones {
  const guardadas = leerJson<Record<string, SolicitudCambio>>('local', CLAVE_SOLICITUDES) ?? {};
  const nuevas = Object.values(guardadas).filter((g) => !base.solicitudes.some((x) => x.id === g.id));
  const solicitudes = [...nuevas.reverse(), ...base.solicitudes.map((x) => guardadas[x.id] ?? x)];
  const inhabiles = leerJson<DiaInhabil[]>('local', CLAVE_INHABILES) ?? base.inhabiles;
  const m = mapaInhabiles(inhabiles);
  const importados = leerJson<PeriodoVacaciones[]>('local', CLAVE_PERIODOS) ?? [];
  const periodos = [...base.periodos, ...importados].map((p) => {
    const f = solicitudes.find((x) => x.estado === 'fir' && x.periodo === p.id && x.inicio !== p.inicio);
    return f ? { ...p, inicio: tramo(f.inicio, p.dias, m)[0], solicitud: f.folio } : p;
  });
  return { ...base, periodos, solicitudes, inhabiles };
}

function guardar(s: SolicitudCambio): SolicitudCambio {
  escribirJson('local', CLAVE_SOLICITUDES, { ...(leerJson<Record<string, SolicitudCambio>>('local', CLAVE_SOLICITUDES) ?? {}), [s.id]: s });
  return s;
}

// shortcut: los cambios se guardan sobre la semilla del día en localStorage; con el API viven en el servidor.
export function crearVacacionesLocal(colaboradores: ServicioColaboradores, ahora: () => Date = () => new Date()): ServicioVacaciones {
  const leer = async () => conCambios(sembrarProgramaVacaciones(await colaboradores.listar(), hoyIso(ahora())));
  return {
    programa: leer,

    async registrarSolicitud(n) {
      const prog = await leer();
      const hoy = hoyIso(ahora());
      const p = prog.periodos.find((x) => x.id === n.periodo && x.colaborador === n.colaborador);
      if (!p) throw new Error('El periodo no pertenece al colaborador.');
      if (prog.solicitudes.some((x) => x.periodo === p.id && (x.estado === 'pend' || x.estado === 'apr'))) throw new Error('El periodo ya tiene un cambio en proceso.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(n.inicio) || n.inicio <= hoy) throw new Error('Las nuevas fechas deben ser posteriores a hoy.');
      if (n.motivo.trim().length < 10 || !n.fechaSolicitud || n.fechaSolicitud > hoy) throw new Error('Datos de la solicitud incompletos.');
      const m = mapaInhabiles(prog.inhabiles);
      const [inicio, fin] = tramo(n.inicio, p.dias, m);
      const [oi, of] = tramo(p.inicio, p.dias, m);
      const año = hoy.slice(0, 4);
      const ultimo = Math.max(130, ...prog.solicitudes.map((x) => Number(x.folio.split('-').pop()) || 0));
      return guardar({
        id: `rn${Date.now()}`, folio: `SV-${año}-${String(ultimo + 1).padStart(4, '0')}`, colaborador: n.colaborador, periodo: p.id,
        inicio, fin, estado: 'pend', fechaSolicitud: n.fechaSolicitud, canal: n.canal, motivo: n.motivo.trim(), registro: n.registro,
        original: { inicio: oi, fin: of }, resolvio: '', fechaResolucion: '', motivoRechazo: '', firmo: '', fechaFirma: '',
        historial: [
          { texto: `Solicitud recibida · ${n.canal}`, fecha: n.fechaSolicitud },
          { texto: `Registrada por ${n.registro} · ${n.turno}`, fecha: hoy },
        ],
      });
    },

    async importarPeriodos(lista: readonly NuevoPeriodo[]) {
      const vigentes = new Set((await colaboradores.listar()).filter((c) => c.estatus === 'act' || c.estatus === 'com').map((c) => c.id));
      for (const n of lista) {
        if (!vigentes.has(n.colaborador) || (n.dias !== 5 && n.dias !== 10) || !/^\d{4}-\d{2}-\d{2}$/.test(n.inicio)) throw new Error('Hay periodos que no se pueden importar.');
      }
      const t = Date.now();
      const nuevos: PeriodoVacaciones[] = lista.map((n, i) => ({ id: `u${t}_${i}`, colaborador: n.colaborador, inicio: n.inicio, dias: n.dias, solicitud: '' }));
      escribirJson('local', CLAVE_PERIODOS, [...(leerJson<PeriodoVacaciones[]>('local', CLAVE_PERIODOS) ?? []), ...nuevos]);
      return nuevos.length;
    },

    async guardarInhabiles(lista: readonly DiaInhabil[]) {
      const fechas = new Set(lista.map((d) => d.fecha));
      const valida = (f: string) => /^\d{4}-\d{2}-\d{2}$/.test(f) && iso(dia(f)) === f;
      if (fechas.size !== lista.length || lista.some((d) => !valida(d.fecha) || d.nombre.trim().length < 3 || (d.tipo !== 'lft' && d.tipo !== 'emp')))
        throw new Error('El catálogo tiene fechas repetidas o incompletas.');
      escribirJson('local', CLAVE_INHABILES, [...lista].sort((a, b) => a.fecha.localeCompare(b.fecha)));
    },

    async resolverSolicitud(id, r) {
      const s = (await leer()).solicitudes.find((x) => x.id === id);
      if (!s) throw new Error('La solicitud no existe.');
      if (s.estado !== (r.accion === 'fir' ? 'apr' : 'pend')) throw new Error('La solicitud ya no está en esa etapa.');
      const hoy = hoyIso(ahora());
      if (r.accion === 'rec' && r.motivo.trim().length < 10) throw new Error('Falta el motivo del rechazo.');
      const evento: EventoSolicitud = {
        texto: r.accion === 'fir' ? `Firmada por ${r.quien} · cambio aplicado` : `${r.accion === 'apr' ? 'Aprobada' : 'Rechazada'} por ${r.quien} · ${r.cargo}`,
        fecha: hoy,
      };
      return guardar({
        ...s,
        estado: r.accion,
        ...(r.accion === 'fir' ? { firmo: r.quien, fechaFirma: hoy } : { resolvio: r.quien, fechaResolucion: hoy }),
        ...(r.accion === 'rec' ? { motivoRechazo: r.motivo.trim() } : {}),
        historial: [...s.historial, evento],
      });
    },
  };
}
