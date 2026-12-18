import { describe, expect, it } from "vitest";
import { cruces, franja, listaDias } from "../modulos/incidencias/reglas";
import {
  generarPlantilla,
  sembrarComisiones,
} from "../servicios/local/colaboradores";
import { sembrarIncidencias } from "../servicios/local/incidencias";
import { sembrarProgramaVacaciones } from "../servicios/local/vacaciones";
import {
  calcularPeriodos,
  mapaInhabiles,
  type PeriodoCalculado,
} from "../modulos/vacaciones/reglas";
import { crearPdf } from "../utilidades/pdf";

const HOY = "2026-12-18";
const lista = sembrarComisiones(generarPlantilla(), HOY);
const programa = sembrarProgramaVacaciones(lista, HOY);
const m = mapaInhabiles(programa.inhabiles);

describe("Incidencias · regla de cruce", () => {
  const periodo = {
    id: "p1",
    colaborador: "c1",
    inicio: "2026-12-21",
    fin: "2026-12-29",
  } as PeriodoCalculado;
  const sinFestivos = mapaInhabiles([]);
  it("cuenta solo los días hábiles de la licencia dentro del periodo", () => {
    const [c] = cruces(
      "c1",
      "2026-12-18",
      "2026-12-23",
      [periodo],
      sinFestivos,
    );
    expect(c?.dias).toEqual(["2026-12-21", "2026-12-22", "2026-12-23"]);
    expect(
      cruces("c2", "2026-12-18", "2026-12-23", [periodo], sinFestivos),
    ).toEqual([]);
    expect(
      cruces("c1", "2026-12-30", "2027-01-02", [periodo], sinFestivos),
    ).toEqual([]);
  });
  it("excluye los inhábiles del catálogo", () => {
    const navidad = mapaInhabiles([
      {
        fecha: "2026-12-25",
        nombre: "Navidad",
        tipo: "lft",
        base: "LFT art. 74",
        activo: true,
      },
    ]);
    expect(
      cruces("c1", "2026-12-24", "2026-12-28", [periodo], navidad)[0]?.dias,
    ).toEqual(["2026-12-24", "2026-12-28"]);
  });
  it("redacta la lista de días por mes", () => {
    expect(listaDias(["2026-12-30", "2026-12-31", "2027-01-04"])).toBe(
      "30 y 31 de diciembre; 4 de enero",
    );
  });
});

describe("Incidencias · semilla local", () => {
  const d = sembrarIncidencias(lista, programa, HOY);
  it("es determinista y cada registro trae su PDF y un colaborador real", () => {
    expect(sembrarIncidencias(lista, programa, HOY)).toEqual(d);
    const ids = new Set(lista.map((c) => c.id));
    expect(d.incidencias.length).toBeGreaterThan(40);
    for (const r of d.incidencias) {
      expect(ids.has(r.colaborador)).toBe(true);
      expect(r.registro <= HOY).toBe(true);
      expect(r.fin >= r.inicio).toBe(true);
      expect(r.pdf.nombre).toMatch(/\.pdf$/);
    }
    expect(new Set(d.incidencias.map((r) => r.folio)).size).toBe(
      d.incidencias.length,
    );
  });
  it("los avisos son las licencias médicas de Vacaciones que cruzan periodos", () => {
    const periodos = calcularPeriodos(programa.periodos, m, programa.licencias);
    const folios = new Set(programa.licencias.map((l) => l.folio));
    expect(d.avisos.length).toBeGreaterThan(0);
    for (const a of d.avisos) {
      const r = d.incidencias.find((x) => x.id === a.incidencia)!;
      expect(r.tipo).toBe("lmd");
      expect(folios.has(r.folio)).toBe(true);
      expect(
        cruces(r.colaborador, r.inicio, r.fin, periodos, m).flatMap(
          (c) => c.dias,
        ),
      ).toEqual(expect.arrayContaining([...a.dias]));
    }
  });
});

describe("PDF generado", () => {
  it("tiene tabla de referencias con desplazamientos exactos y quita acentos", async () => {
    const texto = await crearPdf([[12, "Licencia médica · N.º 10 (ñ)"]]).text();
    expect(texto.startsWith("%PDF-1.4")).toBe(true);
    expect(texto).toContain("(Licencia medica - N.o 10 \\(n\\)) Tj");
    const xref = Number(/startxref\n(\d+)/.exec(texto)![1]);
    expect(texto.slice(xref, xref + 4)).toBe("xref");
    const offsets = [
      ...texto.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm),
    ].map((x) => Number(x[1]));
    offsets.forEach((o, i) =>
      expect(texto.slice(o).startsWith(`${i + 1} 0 obj`)).toBe(true),
    );
  });
});

describe("Incidencias · franja del aviso", () => {
  it("marca licencia, vacaciones y cruce con un día de margen", () => {
    const f = franja(
      "2027-01-04",
      "2027-01-09",
      "2027-01-07",
      "2027-01-13",
      mapaInhabiles([]),
    );
    expect(f[0]).toMatchObject({ fecha: "2027-01-03", clase: "we" });
    expect(f.find((d) => d.fecha === "2027-01-05")?.clase).toBe("lic");
    expect(f.find((d) => d.fecha === "2027-01-07")?.clase).toBe("x");
    expect(f.find((d) => d.fecha === "2027-01-09")?.clase).toBe("xw we");
    expect(f.find((d) => d.fecha === "2027-01-12")?.clase).toBe("vac");
    expect(f.at(-1)?.fecha).toBe("2027-01-14");
  });
});
