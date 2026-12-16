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
import type { EstadoSolicitud, LicenciaMedica, PeriodoVacaciones, ProgramaVacaciones, SolicitudCambio } from '../../modulos/vacaciones/tipos';
import type { ServicioColaboradores, ServicioVacaciones } from '../contratos';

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
      solicitudes.push({ id: `r${solicitudes.length}`, folio, colaborador: p.colaborador, periodo: p.id, inicio: r[0], fin: r[1], estado, fechaSolicitud: sumarDias(hoy, -entero(1, 12)) });
      if (estado === 'fir') periodos[periodos.indexOf(p)] = { ...p, inicio: r[0], solicitud: folio };
      break;
    }
  }

  return { periodos, solicitudes, inhabiles, licencias };
}

export function crearVacacionesLocal(colaboradores: ServicioColaboradores, ahora: () => Date = () => new Date()): ServicioVacaciones {
  return {
    async programa() {
      return sembrarProgramaVacaciones(await colaboradores.listar(), hoyIso(ahora()));
    },
  };
}
