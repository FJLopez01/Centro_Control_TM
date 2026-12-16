/**
 * Lee la primera hoja de un .xlsx como texto (un arreglo por renglón), sin dependencias:
 * un .xlsx es un ZIP con XML; se descomprime con DecompressionStream del navegador.
 * shortcut: solo valores y textos (sin fórmulas ni formatos de fecha); si se necesitan, usar una biblioteca de hojas de cálculo.
 */
export async function leerXlsx(datos: ArrayBuffer): Promise<string[][]> {
  const archivos = await abrirZip(datos);
  const texto = async (nombre: string) => {
    const f = archivos.get(nombre);
    return f ? new TextDecoder().decode(await f()) : "";
  };
  const xml = (s: string) =>
    new DOMParser().parseFromString(s, "application/xml");

  const compartidos = [
    ...xml(await texto("xl/sharedStrings.xml")).getElementsByTagName("si"),
  ].map((si) =>
    [...si.getElementsByTagName("t")].map((t) => t.textContent ?? "").join(""),
  );
  const hoja = [...archivos.keys()]
    .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => numero(a) - numero(b))[0];
  if (!hoja) throw new Error("El archivo no tiene hojas.");

  const filas: string[][] = [];
  for (const row of xml(await texto(hoja)).getElementsByTagName("row")) {
    const fila: string[] = [];
    for (const c of row.getElementsByTagName("c")) {
      const col = columna(c.getAttribute("r") ?? "") ?? fila.length;
      const tipo = c.getAttribute("t");
      const v = c.getElementsByTagName("v")[0]?.textContent ?? "";
      const valor =
        tipo === "s"
          ? (compartidos[Number(v)] ?? "")
          : tipo === "inlineStr"
            ? [...c.getElementsByTagName("t")]
                .map((t) => t.textContent ?? "")
                .join("")
            : v;
      while (fila.length < col) fila.push("");
      fila[col] = valor.trim();
    }
    filas.push(fila);
  }
  return filas;
}

const numero = (n: string) => Number(n.match(/(\d+)\.xml$/)?.[1] ?? 0);

/** «C12» → 2 (columna en base 0). */
function columna(ref: string): number | null {
  const letras = ref.match(/^[A-Z]+/)?.[0];
  if (!letras) return null;
  return [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
}

/** Índice del ZIP (directorio central): nombre → función que devuelve el contenido descomprimido. */
async function abrirZip(
  datos: ArrayBuffer,
): Promise<Map<string, () => Promise<Uint8Array>>> {
  const v = new DataView(datos);
  let fin = -1;
  for (
    let i = datos.byteLength - 22;
    i >= Math.max(0, datos.byteLength - 65557);
    i--
  ) {
    if (v.getUint32(i, true) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) throw new Error("No es un archivo .xlsx válido.");
  const total = v.getUint16(fin + 10, true);
  let p = v.getUint32(fin + 16, true);
  const mapa = new Map<string, () => Promise<Uint8Array>>();
  for (let k = 0; k < total; k++) {
    if (v.getUint32(p, true) !== 0x02014b50)
      throw new Error("No es un archivo .xlsx válido.");
    const metodo = v.getUint16(p + 10, true);
    const tamaño = v.getUint32(p + 20, true);
    const largoNombre = v.getUint16(p + 28, true),
      extra = v.getUint16(p + 30, true),
      comentario = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const nombre = new TextDecoder().decode(
      new Uint8Array(datos, p + 46, largoNombre),
    );
    mapa.set(nombre, async () => {
      const inicio =
        local +
        30 +
        v.getUint16(local + 26, true) +
        v.getUint16(local + 28, true);
      const crudo = new Uint8Array(datos, inicio, tamaño);
      if (metodo === 0) return crudo;
      if (metodo !== 8) throw new Error("Compresión no admitida en el .xlsx.");
      const flujo = new Response(crudo).body!.pipeThrough(
        new DecompressionStream("deflate-raw"),
      );
      return new Uint8Array(await new Response(flujo).arrayBuffer());
    });
    p += 46 + largoNombre + extra + comentario;
  }
  return mapa;
}
