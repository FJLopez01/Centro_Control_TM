/** Word mínimo (.docx) sin dependencias: párrafos y tablas en un ZIP sin compresión. */

const escapar = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fuente = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>';

export function parrafo(
  texto: string,
  o: {
    negrita?: boolean;
    centrado?: boolean;
    tamaño?: number;
    despues?: number;
  } = {},
): string {
  return `<w:p><w:pPr>${o.centrado ? '<w:jc w:val="center"/>' : ""}<w:spacing w:after="${o.despues ?? 80}"/></w:pPr><w:r><w:rPr>${fuente}${o.negrita ? "<w:b/>" : ""}<w:sz w:val="${o.tamaño ?? 20}"/></w:rPr><w:t xml:space="preserve">${escapar(texto)}</w:t></w:r></w:p>`;
}

export function tabla(
  encabezado: readonly string[],
  filas: readonly (readonly string[])[],
): string {
  const celda = (t: string, h = false) =>
    `<w:tc><w:tcPr>${h ? '<w:shd w:val="clear" w:color="auto" w:fill="0F7B62"/>' : ""}</w:tcPr><w:p><w:r><w:rPr>${fuente}<w:sz w:val="16"/>${h ? '<w:b/><w:color w:val="FFFFFF"/>' : ""}</w:rPr><w:t xml:space="preserve">${escapar(t)}</w:t></w:r></w:p></w:tc>`;
  const fila = (f: readonly string[], h = false) =>
    `<w:tr>${f.map((t) => celda(t, h)).join("")}</w:tr>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="BBBBBB"/><w:bottom w:val="single" w:sz="4" w:color="BBBBBB"/><w:insideH w:val="single" w:sz="4" w:color="DDDDDD"/></w:tblBorders></w:tblPr>${fila(encabezado, true)}${filas.map((f) => fila(f)).join("")}</w:tbl>`;
}

const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(u: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of u) c = TABLA_CRC[(c ^ b) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Documento horizontal con el cuerpo dado (párrafos y tablas). */
export function crearDocx(cuerpo: string): Blob {
  const archivos: [string, string][] = [
    [
      "[Content_Types].xml",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ],
    [
      "_rels/.rels",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ],
    [
      "word/document.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${cuerpo}<w:sectPr><w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000"/></w:sectPr></w:body></w:document>`,
    ],
  ];
  const enc = new TextEncoder();
  const partes: Uint8Array[] = [],
    central: Uint8Array[] = [];
  let desplazamiento = 0;
  for (const [n, contenido] of archivos) {
    const nombre = enc.encode(n),
      datos = enc.encode(contenido);
    const cabecera = (tam: number, firma: number) => {
      const v = new DataView(new ArrayBuffer(tam));
      v.setUint32(0, firma, true);
      return v;
    };
    // Local: versión 20, UTF-8 (bit 11), sin compresión.
    const l = cabecera(30, 0x04034b50);
    l.setUint16(4, 20, true);
    l.setUint16(6, 0x0800, true);
    l.setUint16(12, 0x21, true);
    l.setUint32(14, crc32(datos), true);
    l.setUint32(18, datos.length, true);
    l.setUint32(22, datos.length, true);
    l.setUint16(26, nombre.length, true);
    const c = cabecera(46, 0x02014b50);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(14, 0x21, true);
    c.setUint32(16, crc32(datos), true);
    c.setUint32(20, datos.length, true);
    c.setUint32(24, datos.length, true);
    c.setUint16(28, nombre.length, true);
    c.setUint32(42, desplazamiento, true);
    partes.push(new Uint8Array(l.buffer), nombre, datos);
    central.push(new Uint8Array(c.buffer), nombre);
    desplazamiento += 30 + nombre.length + datos.length;
  }
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, archivos.length, true);
  fin.setUint16(10, archivos.length, true);
  fin.setUint32(
    12,
    central.reduce((s, x) => s + x.length, 0),
    true,
  );
  fin.setUint32(16, desplazamiento, true);
  return new Blob(
    [...partes, ...central, new Uint8Array(fin.buffer)] as BlobPart[],
    {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    },
  );
}
