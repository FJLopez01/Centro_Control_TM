import { describe, expect, it } from 'vitest';
import {
  FILTROS_COMISIONADOS,
  aplicarComision,
  avance,
  capturaInicial,
  conteoComisionados,
  filtrarComisionados,
  modosDisponibles,
  resumen,
  textoDias,
  validarComision,
  vigencia,
} from '../modulos/colaboradores/comisiones';
import { claseEstatus, etiquetaEstatus } from '../modulos/colaboradores/reglas';
import type { Colaborador, Comision } from '../modulos/colaboradores/tipos';
import { generarPlantilla, sembrarComisiones } from '../servicios/local/colaboradores';

const HOY = '2026-12-09';
const lista = sembrarComisiones(generarPlantilla(), HOY);
const com = (c: Partial<Comision>): Comision => ({ sentido: 'recibida', coordinacion: 'CGRH', inicio: '2026-01-01', fin: '2027-01-01', oficio: 'OF-1', motivo: '', conclusion: '', ...c });
const buscar = (f: (c: Colaborador) => boolean) => {
  const c = lista.find(f);
  if (!c) throw new Error('No hay colaborador para la prueba');
  return c;
};

describe('Vigencia', () => {
  it('clasifica vigente, por vencer (30 días o menos), vencida, concluida y sin vigencia', () => {
    expect(vigencia(com({ fin: '2027-02-01' }), HOY).estado).toBe('vig');
    expect(vigencia(com({ fin: '2027-01-08' }), HOY)).toEqual({ estado: 'pv', dias: 30 });
    expect(vigencia(com({ fin: '2026-12-03' }), HOY)).toEqual({ estado: 'venc', dias: -6 });
    expect(vigencia(com({ conclusion: '2026-11-01' }), HOY).estado).toBe('conc');
    expect(vigencia(null, HOY).estado).toBe('sin');
  });

  it('describe los días restantes y el avance', () => {
    expect(textoDias(com({ fin: HOY }), vigencia(com({ fin: HOY }), HOY))).toBe('Vence hoy');
    expect(textoDias(com({ fin: '2026-12-08' }), vigencia(com({ fin: '2026-12-08' }), HOY))).toBe('Venció hace 1 día');
    expect(avance(com({ inicio: '2026-12-01', fin: '2026-12-17' }), HOY)).toBe(50);
    expect(avance(com({ inicio: '2026-01-01', fin: '2026-02-01' }), HOY)).toBe(100);
  });
});

describe('Listas de comisionados', () => {
  it('separa recibidos y enviados y calcula el saldo neto', () => {
    const rec = resumen(lista, 'rec', HOY);
    const env = resumen(lista, 'env', HOY);
    expect(rec).toEqual({ activos: 6, porVencer: 1, vencidas: 1, concluidas: 0 });
    expect(env).toEqual({ activos: 4, porVencer: 1, vencidas: 1, concluidas: 2 });
    expect(rec.activos - env.activos).toBe(2);
  });

  it('ordena primero lo urgente y filtra por vigencia con conteos', () => {
    const r = filtrarComisionados(lista, FILTROS_COMISIONADOS, HOY);
    expect(r.map((c) => vigencia(c.comision, HOY).estado).slice(0, 2)).toEqual(['venc', 'pv']);
    const f = { ...FILTROS_COMISIONADOS, pestana: 'env' as const };
    const conteo = conteoComisionados(lista, f, HOY, 'vigencia');
    expect(conteo.get('act')).toBe(4);
    expect(conteo.get('conc')).toBe(2);
    expect(conteo.get('todas')).toBe(6);
    expect(filtrarComisionados(lista, { ...f, vigencia: 'conc' }, HOY)).toHaveLength(2);
  });

  it('busca por coordinación y oficio', () => {
    const f = { ...FILTROS_COMISIONADOS, pestana: 'env' as const, vigencia: 'todas' as const };
    expect(filtrarComisionados(lista, { ...f, busqueda: 'tecnologias' }, HOY)).toHaveLength(1);
    const oficio = buscar((c) => c.comision?.sentido === 'enviada').comision?.oficio ?? '';
    expect(filtrarComisionados(lista, { ...f, busqueda: oficio }, HOY)).toHaveLength(1);
  });
});

describe('Gestión de la comisión', () => {
  const propio = buscar((c) => c.coordinacion === 'CGOFP' && c.estatus === 'act' && !c.comision);
  const enviado = buscar((c) => c.comision?.sentido === 'enviada' && !c.comision.conclusion);
  const recibido = buscar((c) => c.estatus === 'com');

  it('ofrece solo las acciones que aplican', () => {
    expect(modosDisponibles(propio)).toEqual(['enviar']);
    expect(modosDisponibles(enviado)).toEqual(['prorrogar', 'concluir']);
    expect(modosDisponibles({ ...recibido, comision: null })).toEqual(['vigencia']);
    expect(modosDisponibles(buscar((c) => c.estatus === 'baja'))).toEqual([]);
  });

  it('valida destino, fechas y oficio al enviar', () => {
    const f = capturaInicial(propio, HOY, 'enviar');
    expect(validarComision(propio, f)).toEqual({ destino: 'Elige la coordinación destino.', fin: 'Indica la fecha de término.', oficio: 'Captura el número de oficio.' });
    expect(validarComision(propio, { ...f, destino: 'CGRH', fin: HOY, oficio: 'OF-9' }).fin).toBe('Debe ser posterior a la fecha de inicio.');
  });

  it('impide que una nueva comisión se traslape con la anterior', () => {
    const concluido = { ...propio, comision: com({ sentido: 'enviada', inicio: '2026-01-01', fin: '2026-06-30', conclusion: '2026-12-15' }) };
    const f = { ...capturaInicial(concluido, HOY, 'enviar'), destino: 'CGF', fin: '2027-03-01', oficio: 'OF-CGOFP/1' };
    expect(validarComision(concluido, f).inicio).toBe('Debe ser posterior a la comisión anterior (concluyó el 15 dic 2026).');
  });

  it('enviar marca al colaborador como enviado sin perder su plaza', () => {
    const f = { ...capturaInicial(propio, HOY, 'enviar'), destino: 'CGTIC', fin: '2027-06-30', oficio: 'OF-CGOFP/2026/200' };
    const n = aplicarComision(propio, f);
    expect(etiquetaEstatus(n)).toBe('Enviado · a CGTIC');
    expect(claseEstatus(n)).toBe('env');
    expect(n.plaza).toBe(propio.plaza);
  });

  it('la prórroga exige una fecha posterior al término actual', () => {
    const f = { ...capturaInicial(enviado, HOY, 'prorrogar'), nuevoFin: enviado.comision?.fin ?? '', oficio: 'OF-CGOFP/2026/210' };
    expect(validarComision(enviado, f).nuevoFin).toMatch(/^Debe ser posterior al /);
  });

  it('concluir a un recibido lo regresa a su coordinación', () => {
    const f = capturaInicial(recibido, HOY, 'concluir');
    const n = aplicarComision(recibido, f);
    expect(n.estatus).toBe('fin');
    expect(etiquetaEstatus(n)).toBe(`Comisión concluida · regresó a ${recibido.coordinacion}`);
    expect(modosDisponibles(n)).toEqual([]);
  });
});
