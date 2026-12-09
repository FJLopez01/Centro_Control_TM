import { describe, expect, it } from 'vitest';
import { PUESTOS } from '../modulos/colaboradores/catalogos';
import {
  PATRON_CURP,
  PATRON_RFC,
  aplicarCambio,
  filtrarDirectorio,
  FILTROS_VACIOS,
  formularioVacio,
  infoPlaza,
  validarPaso,
  ventanaPaginas,
} from '../modulos/colaboradores/reglas';
import { generarPlantilla } from '../servicios/local/colaboradores';

const HOY = new Date('2026-12-09T12:00:00');
const plantilla = generarPlantilla();

describe('Plantilla sintética', () => {
  it('genera CURP y RFC con el formato que exige la base de datos, sin duplicados', () => {
    expect(plantilla).toHaveLength(36);
    for (const c of plantilla) {
      expect(c.curp).toMatch(PATRON_CURP);
      expect(c.rfc).toMatch(PATRON_RFC);
    }
    expect(new Set(plantilla.map((c) => c.numero)).size).toBe(36);
  });
});

describe('Validación del alta', () => {
  it('exige CURP de 18 y RFC de 13 con formato válido', () => {
    const f = { ...formularioVacio(), curp: 'ABCD', rfc: 'XYZ' };
    const e = validarPaso(0, f, plantilla, HOY);
    expect(e.curp).toBe('La CURP debe tener 18 caracteres.');
    expect(e.rfc).toBe('El RFC debe tener 13 caracteres.');
    const g = { ...f, curp: 'AAAA000000HYNAAA01' };
    expect(validarPaso(0, g, plantilla, HOY).curp).toBe('Formato no válido. Revisa letras y números.');
  });

  it('detecta número de empleado y CURP ya registrados', () => {
    const existente = plantilla[0]!;
    const e = validarPaso(0, { ...formularioVacio(), numero: existente.numero, curp: existente.curp }, plantilla, HOY);
    expect(e.numero).toBe('Este número ya está asignado a otra persona.');
    expect(e.curp).toBe('Esta CURP ya está registrada.');
  });

  it('pide escalón y matrícula solo al personal militar', () => {
    const base = { ...formularioVacio(), fechaIngreso: '2024-02-01', contrato: 'Estructural' as const, nivel: 'P22' as const };
    expect(validarPaso(1, { ...base, tipoPersonal: 'Civil', grado: 'Lic.' }, plantilla, HOY)).toEqual({});
    const mil = validarPaso(1, { ...base, tipoPersonal: 'Militar', grado: 'Mayor' }, plantilla, HOY);
    expect(Object.keys(mil).sort()).toEqual(['escalon', 'matricula']);
  });

  it('rechaza fechas de ingreso futuras o anteriores a 2019', () => {
    const f = { ...formularioVacio(), tipoPersonal: 'Civil' as const, grado: 'C.', contrato: 'Eventual' as const, nivel: '9' as const };
    expect(validarPaso(1, { ...f, fechaIngreso: '2027-01-01' }, plantilla, HOY).fechaIngreso).toBe('La fecha no puede ser futura.');
    expect(validarPaso(1, { ...f, fechaIngreso: '2018-05-01' }, plantilla, HOY).fechaIngreso).toBe('La fecha de ingreso debe ser a partir de 2019.');
  });

  it('exige el puesto de origen al personal externo y el organigrama al propio', () => {
    const f = { ...formularioVacio(), sede: 'Mérida' as const, denominacion: 'Admin' as const, direccion: 'dgo' as const };
    expect(validarPaso(2, { ...f, coordinacion: 'CGTIC' }, plantilla, HOY)).toEqual({ puestoOrigen: 'Escribe el puesto que trae de su coordinación.' });
    expect(validarPaso(2, { ...f, coordinacion: 'CGOFP' }, plantilla, HOY)).toEqual({ puesto: 'Elige un puesto del organigrama.' });
  });

  it('impide ocupar una plaza única ocupada y exige Subgerente para maquinistas', () => {
    const f = { ...formularioVacio(), coordinacion: 'CGOFP', sede: 'Mérida' as const, denominacion: 'Admin' as const, direccion: 'cg' as const, puesto: 'cg' };
    expect(validarPaso(2, f, plantilla, HOY).puesto).toMatch(/^Plaza única ocupada por /);
    const maq = aplicarCambio({ ...f, direccion: 'dgrt' as const, puesto: '' }, 'puesto', 'p_maq', plantilla);
    expect(maq.plaza).toBe('A3'); // A3 quedó libre por una baja
    expect(validarPaso(2, maq, plantilla, HOY).reportaA).toBe('Indica a qué subgerente reporta.');
  });
});

describe('Efectos encadenados de la captura', () => {
  it('limpia el puesto al pasar de personal propio a externo', () => {
    const f = { ...formularioVacio(), coordinacion: 'CGOFP', direccion: 'dgrt' as const, puesto: 'p_atp', plaza: 'A5' };
    const n = aplicarCambio(f, 'coordinacion', 'CGRH', plantilla);
    expect(n).toMatchObject({ puesto: '', plaza: '', reportaA: '', puestoOrigen: '' });
  });

  it('sugiere la denominación del puesto y adapta el grado académico al género', () => {
    const n = aplicarCambio({ ...formularioVacio(), coordinacion: 'CGOFP', direccion: 'dgrt' }, 'puesto', 'p_atp', plantilla);
    expect(n.denominacion).toBe(PUESTOS.p_atp!.denominacion);
    const g = aplicarCambio({ ...formularioVacio(), tipoPersonal: 'Civil', grado: 'Mtro.', genero: 'M' }, 'genero', 'F', plantilla);
    expect(g.grado).toBe('Mtra.');
  });

  it('calcula plazas ocupadas por puesto', () => {
    const info = infoPlaza('s131', plantilla)!;
    expect(info.opciones).toEqual(['A1', 'A2']);
    expect(Object.keys(info.ocupadas).sort()).toEqual(['A1', 'A2']);
  });
});

describe('Directorio', () => {
  it('busca sin distinguir acentos ni mayúsculas, con todas las palabras', () => {
    const r = filtrarDirectorio(plantilla, { ...FILTROS_VACIOS, busqueda: 'TECNICO especializado' });
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((c) => c.puesto === 'p_maq')).toBe(true);
  });

  it('arma la ventana de páginas con saltos', () => {
    expect(ventanaPaginas(1, 4)).toEqual([1, 2, 3, 4]);
    expect(ventanaPaginas(1, 9)).toEqual([1, 2, 3, 4, 5, 'salto', 9]);
    expect(ventanaPaginas(6, 12)).toEqual([1, 'salto', 4, 5, 6, 7, 8, 'salto', 12]);
    expect(ventanaPaginas(12, 12)).toEqual([1, 'salto', 8, 9, 10, 11, 12]);
  });
});
