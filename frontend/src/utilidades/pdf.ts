/** PDF mínimo de una página con texto Helvetica; cada línea es [tamaño de letra, texto] y 0 deja un renglón vacío. */
export function crearPdf(lineas: readonly (readonly [number, string])[]): Blob {
  // shortcut: Helvetica básica solo cubre ASCII, así que se quitan acentos; usar una fuente incrustada si el PDF se vuelve oficial.
  const ascii = (t: string) =>
    t
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[«»“”]/g, '"')
      .replace(/[·–—]/g, "-")
      .replace(/º/g, "o")
      .replace(/[^\x20-\x7E]/g, "")
      .replace(/([\\()])/g, "\\$1");
  let y = 790;
  let texto = "BT\n";
  for (const [tam, t] of lineas) {
    if (tam) texto += `/F1 ${tam} Tf 1 0 0 1 56 ${y} Tm (${ascii(t)}) Tj\n`;
    y -= tam ? tam + 9 : 10;
  }
  texto += "ET\n";
  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${texto.length} >>\nstream\n${texto}endstream`,
  ];
  let salida = "%PDF-1.4\n";
  const posiciones = objetos.map((o, i) => {
    const p = salida.length;
    salida += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return p;
  });
  const xref = salida.length;
  salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}`;
  salida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([salida], { type: "application/pdf" });
}

/** Parte un texto en renglones de hasta `ancho` caracteres. */
export function renglones(texto: string, ancho = 86): string[] {
  const out: string[] = [];
  let actual = "";
  for (const w of texto.split(" ")) {
    if (actual && `${actual} ${w}`.length > ancho) {
      out.push(actual);
      actual = w;
    } else actual = actual ? `${actual} ${w}` : w;
  }
  if (actual) out.push(actual);
  return out;
}
