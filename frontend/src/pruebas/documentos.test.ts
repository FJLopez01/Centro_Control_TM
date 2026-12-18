import { describe, expect, it } from "vitest";
import {
  generarPlantilla,
  sembrarComisiones,
} from "../servicios/local/colaboradores";
import { sembrarProgramaVacaciones } from "../servicios/local/vacaciones";
import { DIRECCIONES } from "../modulos/colaboradores/catalogos";
import {
  calcularPeriodos,
  mapaInhabiles,
  plantillaVacaciones,
} from "../modulos/vacaciones/reglas";
import {
  docxRemision,
  docxSolicitud,
  filasRemision,
} from "../modulos/vacaciones/reglasDocumentos";

const hoy = "2026-12-16";
const lista = sembrarComisiones(generarPlantilla(), hoy);
const programa = sembrarProgramaVacaciones(lista, hoy);
const inhabiles = mapaInhabiles(programa.inhabiles);
const datos = {
  plantilla: plantillaVacaciones(lista),
  personas: new Map(lista.map((c) => [c.id, c])),
  programa,
  inhabiles,
  periodos: calcularPeriodos(programa.periodos, inhabiles, programa.licencias),
};
const texto = async (b: Blob) =>
  new TextDecoder().decode(await b.arrayBuffer());

describe("Documentos", () => {
  it("la remisión lista los periodos del año, por Dirección", () => {
    const todas = filasRemision(datos, 2027, "");
    const d1 = DIRECCIONES.find((d) => d.numero === "1")!;
    const dir1 = filasRemision(datos, 2027, d1.id);
    expect(todas.length).toBe(
      datos.periodos.filter((e) => e.inicio.startsWith("2027")).length,
    );
    expect(dir1.length).toBeGreaterThan(0);
    expect(dir1.every((f) => f.direccion === "1")).toBe(true);
    const orden = todas.map((f) => ["CG", "1", "2", "3"].indexOf(f.direccion));
    expect(orden).toEqual([...orden].sort((a, b) => a - b));
  });

  it("genera un .docx con el contenido y los caracteres escapados", async () => {
    const filas = filasRemision(datos, 2027, "");
    const rem = await texto(
      docxRemision(filas, 2027, "Direcciones 1, 2 & 3", hoy),
    );
    expect(rem.startsWith("PK")).toBe(true);
    expect(rem).toContain("word/document.xml");
    expect(rem).toContain("Remisión de los Periodos Vacacionales 2027");
    expect(rem).toContain("Direcciones 1, 2 &amp; 3");
    expect(rem).toContain(filas[0]!.nombre);

    const s = programa.solicitudes[0]!;
    const sol = await texto(docxSolicitud(s, datos));
    expect(sol).toContain(`Folio ${s.folio}`);
    expect(sol).toContain(s.motivo);
  });
});
