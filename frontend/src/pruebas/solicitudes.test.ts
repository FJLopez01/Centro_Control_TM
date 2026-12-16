import { describe, expect, it } from "vitest";
import type { ServicioColaboradores } from "../servicios/contratos";
import {
  generarPlantilla,
  sembrarComisiones,
} from "../servicios/local/colaboradores";
import { crearVacacionesLocal } from "../servicios/local/vacaciones";
import {
  calcularPeriodos,
  mapaInhabiles,
  tramo,
} from "../modulos/vacaciones/reglas";
import {
  enCurso,
  puedeAprobar,
  puedeFirmar,
  revisar,
  titular,
} from "../modulos/vacaciones/reglasSolicitudes";

const ahora = () => new Date(2026, 11, 16, 12);
const lista = sembrarComisiones(generarPlantilla(), "2026-12-16");
const servicio = () =>
  crearVacacionesLocal(
    { listar: async () => lista } as unknown as ServicioColaboradores,
    ahora,
  );

describe("Solicitudes de cambio", () => {
  it("registra, aprueba y firma; la firma mueve el periodo y se conserva entre lecturas", async () => {
    const v = servicio();
    const prog = await v.programa();
    const ocupados = new Set(
      prog.solicitudes.filter(enCurso).map((s) => s.periodo),
    );
    const p = prog.periodos.find(
      (x) =>
        x.inicio > "2027-02-01" &&
        x.inicio < "2027-05-01" &&
        !ocupados.has(x.id) &&
        x.dias === 5,
    )!;
    const nueva = await v.registrarSolicitud({
      colaborador: p.colaborador,
      periodo: p.id,
      inicio: "2027-06-05",
      motivo: "Curso de capacitación en esas fechas.",
      canal: "Correo institucional",
      fechaSolicitud: "2026-12-15",
      registro: "Elena Ruiz",
      turno: "turnada a su Director",
    });
    // El 5 de junio de 2027 es sábado: el periodo inicia el lunes.
    expect([nueva.estado, nueva.inicio, nueva.folio]).toEqual([
      "pend",
      "2027-06-07",
      "SV-2026-0143",
    ]);
    await expect(
      v.resolverSolicitud(nueva.id, { accion: "fir", quien: "X", cargo: "Y" }),
    ).rejects.toThrow();
    await expect(
      v.registrarSolicitud({
        ...nueva,
        motivo: "Otra vez el mismo periodo.",
        turno: "",
      }),
    ).rejects.toThrow("cambio en proceso");

    await v.resolverSolicitud(nueva.id, {
      accion: "apr",
      quien: "Directora",
      cargo: "Directora de Área",
    });
    const firmada = await v.resolverSolicitud(nueva.id, {
      accion: "fir",
      quien: "Coordinador",
      cargo: "Coordinador de la CGOFP",
    });
    expect(firmada.historial.map((h) => h.texto)).toEqual([
      "Solicitud recibida · Correo institucional",
      "Registrada por Elena Ruiz · turnada a su Director",
      "Aprobada por Directora · Directora de Área",
      "Firmada por Coordinador · cambio aplicado",
    ]);
    const despues = await servicio().programa();
    expect(despues.periodos.find((x) => x.id === p.id)).toMatchObject({
      inicio: "2027-06-07",
      solicitud: firmada.folio,
    });
    expect(despues.solicitudes[0]).toMatchObject({
      id: nueva.id,
      estado: "fir",
    });
  });

  it("el rechazo exige motivo y solo el Director del área aprueba", async () => {
    const v = servicio();
    const prog = await v.programa();
    const s = prog.solicitudes.find((x) => x.estado === "pend")!;
    const persona = lista.find((c) => c.id === s.colaborador)!;
    await expect(
      v.resolverSolicitud(s.id, {
        accion: "rec",
        quien: "D",
        cargo: "D",
        motivo: "corto",
      }),
    ).rejects.toThrow();
    expect(puedeAprobar(persona.direccion, s, persona)).toBe(true);
    expect(puedeAprobar("adm", s, persona)).toBe(false);
    expect(puedeFirmar("coord", s)).toBe(false);
    expect(titular("dgrt", lista).cargo).toMatch(
      /^Director(a)? de Recursos Técnicos$/,
    );
  });

  it("alerta tamaños inválidos, cruces de semestre y saldo insuficiente", async () => {
    const prog = await servicio().programa();
    const m = mapaInhabiles(prog.inhabiles);
    const periodos = calcularPeriodos(prog.periodos, m, prog.licencias);
    const ctx = {
      personas: new Map(lista.map((c) => [c.id, c])),
      periodos,
      solicitudes: prog.solicitudes,
      licencias: prog.licencias,
      inhabiles: m,
    };
    const p = periodos.find(
      (x) => x.semestre === "2027-1" && x.dias === 5 && !x.licencia,
    )!;
    const base = {
      id: "x",
      colaborador: p.colaborador,
      periodo: p.id,
      estado: "pend" as const,
    };
    const titulos = (inicio: string, fin: string) =>
      revisar({ ...base, inicio, fin }, ctx, "2026-12-16").alertas.map(
        (a) => a.titulo,
      );
    expect(titulos("2027-06-28", "2027-07-02")).toContain(
      "Cruza de un semestre a otro",
    );
    expect(titulos("2027-03-01", "2027-03-03")).toContain(
      "Debe ser de 5 o 10 días hábiles",
    );
    const [a, b] = tramo("2027-03-08", 15, m);
    expect(titulos(a, b)).toContain("Saldo del semestre insuficiente");
  });
});
