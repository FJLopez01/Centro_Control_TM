import { describe, expect, it } from 'vitest';
import { COORDINACION_PROPIA, PUESTOS } from '../modulos/colaboradores/catalogos';
import { comisionEnCurso } from '../modulos/colaboradores/comisiones';
import {
  aplicarMovimiento,
  capturaInicial,
  conteoBitacora,
  filtrarBitacora,
  indicadoresBitacora,
  puedeAplicar,
  registroMovimiento,
  validarMovimiento,
  type CapturaMovimiento,
  type Movimiento,
} from '../modulos/colaboradores/reglasMovimientos';
import type { Colaborador } from '../modulos/colaboradores/tipos';
import { generarPlantilla, sembrarBitacora, sembrarComisiones } from '../servicios/local/colaboradores';

const HOY = '2026-12-09';
const lista = sembrarComisiones(generarPlantilla(), HOY);
const buscar = (f: (c: Colaborador) => boolean) => {
  const c = lista.find(f);
  if (!c) throw new Error('No hay colaborador para la prueba');
  return c;
};
const propioActivo = (c: Colaborador) => c.coordinacion === COORDINACION_PROPIA && c.estatus === 'act' && !comisionEnCurso(c);

function captura<T extends CapturaMovimiento['tipo']>(tipo: T, c: Colaborador, cambios: Partial<Extract<CapturaMovimiento, { tipo: T }>['datos']>) {
  const base = capturaInicial(tipo, c, HOY);
  return { tipo, datos: { ...base.datos, ...cambios } } as unknown as Extract<CapturaMovimiento, { tipo: T }>;
}

describe('Información personal', () => {
  const c = buscar((x) => propioActivo(x) && x.tipoPersonal === 'Civil');

  it('exige teléfono de 10 dígitos, correo válido y al menos un cambio', () => {
    expect(validarMovimiento(c, captura('edit', c, { telefono: '99812' }), lista).telefono).toMatch(/10 dígitos/);
    expect(validarMovimiento(c, captura('edit', c, { correo: 'sin-arroba' }), lista).correo).toBeTruthy();
    expect(validarMovimiento(c, captura('edit', c, {}), lista)._).toMatch(/No hay cambios/);
  });

  it('exige escalón y matrícula al personal militar', () => {
    const m = buscar((x) => propioActivo(x) && x.tipoPersonal === 'Militar');
    const e = validarMovimiento(m, captura('edit', m, { escalon: '1/', matricula: 'AB1' }), lista);
    expect(e.escalon).toBeTruthy();
    expect(e.matricula).toBeTruthy();
  });

  it('aplica el cambio y lo resume en la bitácora', () => {
    const m = captura('edit', c, { telefono: '9981234567' });
    expect(validarMovimiento(c, m, lista)).toEqual({});
    expect(aplicarMovimiento(c, m).telefono).toBe('9981234567');
    expect(registroMovimiento(c, m)).toEqual({ tipo: 'edit', detalle: 'Actualizó teléfono' });
  });
});

describe('Puesto, adscripción y plaza', () => {
  it('rechaza una plaza única ocupada por otra persona', () => {
    const titular = buscar((x) => x.estatus !== 'baja' && PUESTOS[x.puesto]?.tipo === 'u');
    const c = buscar((x) => propioActivo(x) && x.id !== titular.id);
    const e = validarMovimiento(c, captura('pue', c, { direccion: titular.direccion, puesto: titular.puesto, plaza: '', motivo: 'Promoción' }), lista);
    expect(e.puesto).toMatch(/ocupada por/);
  });

  it('rechaza una plaza ocupada en un puesto multiplaza y acepta una libre', () => {
    const c = buscar((x) => propioActivo(x) && PUESTOS[x.puesto]?.tipo === 'm' && Boolean(x.plaza));
    const otro = buscar((x) => x.id !== c.id && x.puesto === c.puesto && x.estatus !== 'baja' && Boolean(x.plaza));
    const ocupada = validarMovimiento(c, captura('pue', c, { plaza: otro.plaza, motivo: 'Permuta' }), lista);
    expect(ocupada.plaza).toMatch(/ocupada por/);

    const libre = captura('pue', c, { sede: c.sede === 'Mérida' ? 'Cancún' : 'Mérida', motivo: 'Reasignación operativa' });
    expect(validarMovimiento(c, libre, lista)).toEqual({});
    const nuevo = aplicarMovimiento(c, libre);
    expect(nuevo.sede).toBe(libre.datos.sede);
    expect(nuevo.plaza).toBe(c.plaza);
  });

  it('pide motivo y al menos un cambio', () => {
    const c = buscar(propioActivo);
    expect(validarMovimiento(c, captura('pue', c, {}), lista).motivo).toBeTruthy();
    expect(validarMovimiento(c, captura('pue', c, { motivo: 'Otro' }), lista)._).toMatch(/al menos un cambio/);
  });
});

describe('Baja', () => {
  it('no acepta una fecha anterior al ingreso', () => {
    const c = buscar(propioActivo);
    const e = validarMovimiento(c, captura('baja', c, { motivo: 'Jubilación', fecha: '1990-01-01' }), lista);
    expect(e.fecha).toMatch(/anterior al ingreso/);
  });

  it('cambia el estatus, guarda el motivo y concluye la comisión activa con la misma fecha', () => {
    const c = buscar((x) => x.comision?.sentido === 'enviada' && Boolean(comisionEnCurso(x)));
    const m = captura('baja', c, { motivo: 'Renuncia voluntaria', fecha: HOY });
    expect(validarMovimiento(c, m, lista)).toEqual({});
    const nuevo = aplicarMovimiento(c, m);
    expect(nuevo).toMatchObject({ estatus: 'baja', fechaBaja: HOY, motivoBaja: 'Renuncia voluntaria' });
    expect(nuevo.comision?.conclusion).toBe(HOY);
    expect(puedeAplicar('edit', nuevo)).toBe(false);
  });
});

describe('Bitácora', () => {
  const bitacora = sembrarBitacora(lista, HOY, 'Elena Ruiz');
  const porId = new Map(lista.map((c) => [c.id, c]));

  it('se ordena del movimiento más reciente al más antiguo', () => {
    const claves = bitacora.map((m) => m.fecha + m.hora);
    expect(claves).toEqual([...claves].sort().reverse());
  });

  it('cuenta las conclusiones como comisiones y filtra por persona', () => {
    const vacio = { tipo: '', busqueda: '', colaboradorId: '' } as const;
    const com = filtrarBitacora(bitacora, { ...vacio, tipo: 'com' }, porId);
    expect(com.some((m) => m.tipo === 'concl')).toBe(true);
    expect(conteoBitacora(bitacora, vacio, porId).get('com')).toBe(com.length);
    const id = bitacora[0]!.colaboradorId;
    expect(filtrarBitacora(bitacora, { ...vacio, colaboradorId: id }, porId).every((m) => m.colaboradorId === id)).toBe(true);
  });

  it('los indicadores solo cuentan los últimos 30 días', () => {
    const m = (fecha: string, tipo: Movimiento['tipo']): Movimiento => ({ id: fecha + tipo, tipo, colaboradorId: 'x', detalle: '', fecha, hora: '10:00', usuario: 'u' });
    const k = indicadoresBitacora([m('2026-12-01', 'baja'), m('2026-11-20', 'concl'), m('2026-10-01', 'pue')], HOY);
    expect(k.map((x) => x.valor)).toEqual([2, 1, 1, 0]);
  });
});
