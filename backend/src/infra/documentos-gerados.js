const FONTE = "Times New Roman";
const linhasDe = (texto) => String(texto ?? "").replace(/\r/g, "").split("\n");

const trechos = (linha) => linha.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) => (t.startsWith("**") && t.endsWith("**") ? { texto: t.slice(2, -2), negrito: true } : { texto: t, negrito: false }));

export const gerarDocx = async ({ titulo, texto }) => {
  const { AlignmentType, Document, Packer, Paragraph, TextRun } = await import("docx");
  const paragrafos = [];
  if (titulo) paragrafos.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 300 }, children: [new TextRun({ text: titulo, bold: true, size: 28, font: FONTE })] }));
  for (const linha of linhasDe(texto)) {
    if (!linha.trim()) {
      paragrafos.push(new Paragraph({ children: [] }));
      continue;
    }
    const centralizado = linha.startsWith("# ");
    const conteudo = centralizado ? linha.slice(2) : linha;
    paragrafos.push(
      new Paragraph({
        alignment: centralizado ? AlignmentType.CENTER : AlignmentType.JUSTIFIED,
        spacing: { after: 120, line: 320 },
        children: trechos(conteudo).map((t) => new TextRun({ text: t.texto, bold: t.negrito || centralizado, size: 24, font: FONTE })),
      })
    );
  }
  return Packer.toBuffer(new Document({ sections: [{ properties: { page: { margin: { top: 1701, bottom: 1134, left: 1701, right: 1134 } } }, children: paragrafos }] }));
};

export const gerarPdf = async ({ titulo, texto }) => {
  const { default: PDFDocument } = await import("pdfkit");
  return new Promise((resolver, rejeitar) => {
    const doc = new PDFDocument({ size: "A4", margins: { top: 85, bottom: 57, left: 85, right: 57 }, info: { Title: titulo ?? "Documento" } });
    const partes = [];
    doc.on("data", (p) => partes.push(p));
    doc.on("end", () => resolver(Buffer.concat(partes)));
    doc.on("error", rejeitar);
    if (titulo) doc.font("Times-Bold").fontSize(14).text(titulo, { align: "center" }).moveDown(1.2);
    for (const linha of linhasDe(texto)) {
      if (!linha.trim()) {
        doc.moveDown(0.6);
        continue;
      }
      const centralizado = linha.startsWith("# ");
      const conteudo = centralizado ? linha.slice(2) : linha;
      const partesDaLinha = trechos(conteudo);
      partesDaLinha.forEach((t, i) => {
        doc.font(t.negrito || centralizado ? "Times-Bold" : "Times-Roman").fontSize(12).text(t.texto, { align: centralizado ? "center" : "justify", continued: i < partesDaLinha.length - 1, lineGap: 3 });
      });
    }
    doc.end();
  });
};
