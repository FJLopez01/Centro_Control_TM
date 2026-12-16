import { describe, expect, it } from 'vitest';
import { generarPlantilla, sembrarComisiones } from '../servicios/local/colaboradores';
import { sembrarProgramaVacaciones } from '../servicios/local/vacaciones';
import { construirEventos, desplazar, ventana, visibles } from '../modulos/vacaciones/reglasCalendario';
import { celdaSemestre, filasVacacionista, mesesAntiguedad, ordenar, textoAntiguedad } from '../modulos/vacaciones/reglasVacacionista';
import type { Colaborador } from '../modulos/colaboradores/tipos';
import {
  calcularPeriodos,
  derecho,
  dia,
  habiles,
  inhabilesBase,
  iso,
  mapaInhabiles,
  rango,
  saldo,
  seisMeses,
  semestre,
  tramo,
} from '../modulos/vacaciones/reglas';

const m = mapaInhabiles([...inhabilesBase(2026), ...inhabilesBase(2027)]);
const fechas = (año: number) => inhabilesBase(año).map((h) => `${h.fecha} ${h.nombre}`);

describe('Vacaciones · reglas', () => {
  it('calcula los días inhábiles del año, con lunes y Semana Santa móviles', () => {
    expect(fechas(2026)).toEqual(expect.arrayContaining(['2026-02-02 Día de la Constitución', '2026-03-16 Natalicio de Benito Juárez', '2026-04-02 Jueves Santo', '2026-04-03 Viernes Santo', '2026-11-16 Día de la Revolución']));
    expect(fechas(2027)).toEqual(expect.arrayContaining(['2027-02-01 Día de la Constitución', '2027-03-15 Natalicio de Benito Juárez', '2027-03-25 Jueves Santo', '2027-03-26 Viernes Santo', '2027-11-15 Día de la Revolución']));
  });

  it('cuenta días hábiles y alarga el periodo por fines de semana y festivos', () => {
    expect(tramo('2026-12-14', 10, m)).toEqual(['2026-12-14', '2026-12-29']);
    expect(habiles('2026-12-14', '2026-12-29', m)).toBe(10);
    // Empieza en sábado: arranca el lunes siguiente y salta Nochebuena y Navidad.
    expect(tramo('2026-12-19', 5, m)).toEqual(['2026-12-21', '2026-12-29']);
    // Un festivo desactivado sí se trabaja.
    const sinNavidad = mapaInhabiles(inhabilesBase(2026).map((h) => ({ ...h, activo: !h.fecha.endsWith('12-25') })));
    expect(habiles('2026-12-21', '2026-12-29', sinNavidad)).toBe(6);
  });

  it('da 10 días por semestre al cumplir seis meses a más tardar al cierre', () => {
    expect(seisMeses('2026-08-31')).toBe('2027-02-28');
    expect(semestre('2026-06-30')).toBe('2026-1');
    expect(semestre('2026-07-01')).toBe('2026-2');
    expect(derecho('2026-06-30', '2026-2')).toBe(10);
    expect(derecho('2026-07-01', '2026-2')).toBe(0);
  });

  it('numera los periodos por semestre y no descuenta los que coinciden con licencia', () => {
    const periodos = calcularPeriodos(
      [
        { id: 'a', colaborador: 'c1', inicio: '2027-02-08', dias: 5, solicitud: '' },
        { id: 'b', colaborador: 'c1', inicio: '2027-05-03', dias: 5, solicitud: '' },
        { id: 'c', colaborador: 'c1', inicio: '2027-08-02', dias: 10, solicitud: '' },
      ],
      m,
      [{ id: 'L0', folio: 'LM-2027-0041', colaborador: 'c1', inicio: '2027-05-04', fin: '2027-05-06' }],
    );
    expect(periodos.map((p) => p.ranura)).toEqual(['Periodo 1', 'Periodo 2', 'Periodos 3 y 4']);
    expect(periodos[1]?.licencia?.folio).toBe('LM-2027-0041');
    expect(saldo('2020-01-01', '2027-1', periodos, '2027-01-10')).toEqual({ derecho: 10, ocupados: 5, disponibles: 5, cerrado: false });
  });

  it('formatea rangos cortos y largos', () => {
    expect(rango('2026-12-14', '2026-12-18')).toBe('14–18 dic 2026');
    expect(rango('2026-11-26', '2026-12-02', true)).toBe('26 de noviembre al 2 de diciembre de 2026');
    expect(rango('2026-12-28', '2027-01-04')).toBe('28 dic 2026 – 4 ene 2027');
  });
});

describe('Vacaciones · calendario', () => {
  it('arma ventanas que empiezan en lunes y se desplazan entre años', () => {
    const mes = ventana('mes', '2026-12-16');
    expect([iso(mes.a), iso(mes.b), mes.titulo]).toEqual(['2026-11-30', '2027-01-03', 'Diciembre 2026']);
    expect(ventana('semana', '2026-12-16').titulo).toBe('Semana del 14–20 dic 2026');
    expect(desplazar('mes', '2026-12-16', 1)).toBe('2027-01-01');
    expect(desplazar('mes', '2026-01-10', -1)).toBe('2025-12-01');
  });

  it('la semilla respeta las reglas y los filtros ocultan pendientes y direcciones', () => {
    const hoy = '2026-12-16';
    const lista = sembrarComisiones(generarPlantilla(), hoy);
    const programa = sembrarProgramaVacaciones(lista, hoy);
    const mapa = mapaInhabiles(programa.inhabiles);
    const periodos = calcularPeriodos(programa.periodos, mapa, programa.licencias);
    const personas = new Map(lista.map((c) => [c.id, c]));
    for (const p of periodos) {
      const c = personas.get(p.colaborador);
      expect(semestre(p.fin)).toBe(p.semestre);
      expect(p.inicio >= seisMeses(c?.fechaIngreso ?? '')).toBe(true);
      expect(habiles(p.inicio, p.fin, mapa)).toBe(p.dias);
    }
    expect(programa.solicitudes.map((s) => s.estado)).toEqual(expect.arrayContaining(['pend', 'apr', 'rec', 'fir']));

    const eventos = construirEventos(periodos, programa.solicitudes, personas, mapa);
    const año = { a: dia('2027-01-01'), b: dia('2027-12-31') };
    const todos = visibles(eventos, año.a, año.b, { direccion: '', denominacion: '', pendientes: true });
    expect(todos.some((e) => e.estado === 'pend')).toBe(true);
    expect(visibles(eventos, año.a, año.b, { direccion: '', denominacion: '', pendientes: false }).some((e) => e.estado === 'pend')).toBe(false);
    expect(visibles(eventos, año.a, año.b, { direccion: 'dgrt', denominacion: '', pendientes: true }).every((e) => e.persona.direccion === 'dgrt')).toBe(true);
  });
});

describe('Vacacionista', () => {
  const persona = (id: string, fechaIngreso: string) => ({ id, fechaIngreso }) as Colaborador;
  const per = (colaborador: string, inicio: string, dias: 5 | 10) => ({ id: `${colaborador}-${inicio}`, colaborador, inicio, dias, solicitud: '' });

  it('calcula saldo por semestre, días vencidos, próximo periodo y estado', () => {
    const m = mapaInhabiles(inhabilesBase(2026));
    const periodos = calcularPeriodos([per('a', '2026-03-02', 5), per('a', '2026-08-03', 10), per('b', '2026-12-14', 5), per('b', '2027-01-11', 5)], m, []);
    const [a, b, c] = filasVacacionista([persona('a', '2020-01-01'), persona('b', '2020-01-01'), persona('c', '2026-10-01')], periodos, [], 2026, '2026-12-16');
    expect([a!.s1.disponibles, a!.s1.perdidos, a!.s2.disponibles, a!.estado]).toEqual([5, 5, 0, 'sin']);
    expect([b!.estado, b!.proximo?.inicio]).toEqual(['on', '2027-01-11']);
    expect([c!.s2.derecho, c!.sinDerechoAun, c!.estado]).toEqual([0, true, 'sin']);
    expect(celdaSemestre(a!.s1, '2026-12-16')).toMatchObject({ nota: '5 vencidos', clase: 'closed lost' });
    expect(celdaSemestre(b!.s2, '2026-12-16').nota).toBe('Vence 31 dic');
    expect(ordenar([a!, b!, c!], 'ocu', false).map((f) => f.persona.id)).toEqual(['a', 'b', 'c']);
  });

  it('cuenta antigüedad en meses completos', () => {
    expect(mesesAntiguedad('2025-04-02', '2026-12-16')).toBe(20);
    expect(mesesAntiguedad('2026-11-17', '2026-12-16')).toBe(0);
    expect(textoAntiguedad(20)).toBe('1 año');
  });
});
