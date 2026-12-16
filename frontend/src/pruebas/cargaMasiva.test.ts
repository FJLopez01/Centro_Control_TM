import { describe, expect, it } from "vitest";
import {
  generarPlantilla,
  sembrarComisiones,
} from "../servicios/local/colaboradores";
import { sembrarProgramaVacaciones } from "../servicios/local/vacaciones";
import {
  calcularPeriodos,
  mapaInhabiles,
  plantillaVacaciones,
} from "../modulos/vacaciones/reglas";
import {
  leerCsv,
  leerRango,
  seImporta,
  validarCarga,
} from "../modulos/vacaciones/reglasCarga";
import { leerXlsx } from "../utilidades/leerXlsx";

const hoy = "2026-12-16";
const lista = sembrarComisiones(generarPlantilla(), hoy);
const prog = sembrarProgramaVacaciones(lista, hoy);
const inhabiles = mapaInhabiles(prog.inhabiles);
const periodos = calcularPeriodos(prog.periodos, inhabiles, prog.licencias);
const ctx = {
  plantilla: plantillaVacaciones(lista),
  periodos,
  licencias: prog.licencias,
  inhabiles,
};
/** Alguien con derecho completo y sin nada programado en 2027. */
const libre = ctx.plantilla.find(
  (c) =>
    c.fechaIngreso < "2026-01-01" &&
    !periodos.some(
      (e) => e.colaborador === c.id && e.inicio.startsWith("2027"),
    ),
)!;
const conPeriodo = periodos.find(
  (e) => e.inicio.startsWith("2027-0") && e.semestre === "2027-1",
)!;

describe("Carga masiva", () => {
  it("lee rangos en varios formatos y rechaza los que no existen", () => {
    expect(leerRango("08/02/2027 al 12/02/2027")).toEqual({
      inicio: "2027-02-08",
      fin: "2027-02-12",
    });
    expect(leerRango("15 al 19 de febrero de 2027")).toEqual({
      inicio: "2027-02-15",
      fin: "2027-02-19",
    });
    expect(leerRango("28 dic 2026 al 8 ene 2027")).toEqual({
      inicio: "2026-12-28",
      fin: "2027-01-08",
    });
    expect(leerRango("Setiembre")).toEqual({
      error: "No se reconoce el rango «Setiembre»",
    });
    expect(leerRango("31/02/2027 al 05/03/2027")).toEqual({
      error: "Fecha inexistente: 31/02/2027",
    });
    expect(leerRango(" — ")).toBeNull();
  });

  it("lee CSV con punto y coma, comillas y encabezado", () => {
    expect(
      leerCsv(
        '﻿N.º;Nombre;Periodo 1\r\n123;"PÉREZ; ANA";"1 al 5 feb 2027"\n\n',
      ),
    ).toEqual([["123", "PÉREZ; ANA", "1 al 5 feb 2027"]]);
  });

  it("valida cada renglón: une 10 días, separa semestres, detecta empalmes, duplicados y saldo", () => {
    const filas = validarCarga(
      [
        [
          libre.numero,
          "",
          "01/03/2027 al 12/03/2027",
          "",
          "02/08/2027 al 06/08/2027",
          "",
        ],
        [libre.numero, "", "", "", "04/10/2027 al 08/10/2027", ""],
        ["39999", "NADIE", "08/02/2027 al 12/02/2027"],
        [
          lista.find((c) => c.id === conPeriodo.colaborador)!.numero,
          "",
          `${conPeriodo.inicio.split("-").reverse().join("/")} al ${conPeriodo.fin.split("-").reverse().join("/")}`,
        ],
      ],
      ctx,
      hoy,
    );
    const [a, b, c, d] = filas;
    expect(a!.nivel).toBe("ok");
    expect(a!.bloques.map((x) => [x.etiqueta, x.dias])).toEqual([
      ["Periodos 1 + 2", 10],
      ["Periodo 3", 5],
    ]);
    expect(b!.mensajes[0]!.texto).toMatch(
      /^N\.º repetido: ya viene en la fila 1/,
    );
    expect(c!.mensajes[0]!.texto).toBe(
      "N.º 39999 no existe en el directorio vigente",
    );
    expect(
      d!.mensajes.some((m) => /se empalma con su periodo/.test(m.texto)),
    ).toBe(true);
    expect(filas.filter((f) => seImporta(f, new Set()))).toEqual([a]);

    const [e] = validarCarga(
      [[libre.numero, "", "21/06/2027 al 02/07/2027"]],
      ctx,
      hoy,
    );
    expect(e!.mensajes[0]!.texto).toMatch(/^Periodo 1: cruza de junio a julio/);
    const [f] = validarCarga(
      [
        [
          libre.numero,
          "",
          "01/03/2027 al 12/03/2027",
          "05/04/2027 al 09/04/2027",
        ],
      ],
      ctx,
      hoy,
    );
    expect(f!.mensajes[0]!.texto).toMatch(
      /^Periodo 1: suma 10 días hábiles.*deja vacío el Periodo 2$/,
    );
  });

  it("lee la primera hoja de un .xlsx comprimido", async () => {
    const xlsx = await zip({
      "xl/sharedStrings.xml":
        "<sst><si><t>N.º</t></si><si><r><t>08/02/2027 </t></r><r><t>al 12/02/2027</t></r></si></sst>",
      "xl/worksheets/sheet1.xml":
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2"><v>10349</v></c><c r="C2" t="s"><v>1</v></c></row></sheetData></worksheet>',
    });
    expect(await leerXlsx(xlsx)).toEqual([
      ["N.º"],
      ["10349", "", "08/02/2027 al 12/02/2027"],
    ]);
    await expect(leerXlsx(new ArrayBuffer(40))).rejects.toThrow(
      "No es un archivo .xlsx válido.",
    );
  });
});

/** ZIP mínimo con entradas comprimidas (deflate), como los que produce Excel. */
async function zip(archivos: Record<string, string>): Promise<ArrayBuffer> {
  const partes: Uint8Array[] = [],
    central: Uint8Array[] = [];
  let desplazamiento = 0;
  for (const [nombre, contenido] of Object.entries(archivos)) {
    const n = new TextEncoder().encode(nombre);
    const datos = new Uint8Array(
      await new Response(
        new Response(new TextEncoder().encode(contenido)).body!.pipeThrough(
          new CompressionStream("deflate-raw"),
        ),
      ).arrayBuffer(),
    );
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(8, 8, true);
    local.setUint32(18, datos.length, true);
    local.setUint16(26, n.length, true);
    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(10, 8, true);
    dir.setUint32(20, datos.length, true);
    dir.setUint16(28, n.length, true);
    dir.setUint32(42, desplazamiento, true);
    partes.push(new Uint8Array(local.buffer), n, datos);
    central.push(new Uint8Array(dir.buffer), n);
    desplazamiento += 30 + n.length + datos.length;
  }
  const tamañoCentral = central.reduce((s, x) => s + x.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(10, Object.keys(archivos).length, true);
  fin.setUint32(12, tamañoCentral, true);
  fin.setUint32(16, desplazamiento, true);
  return new Blob([
    ...partes,
    ...central,
    new Uint8Array(fin.buffer),
  ] as BlobPart[]).arrayBuffer();
}
