/** Documento PDF de texto, listas e tabelas. Fontes padrão do PDF: cobrem o português sem embutir arquivo. */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export type PdfBlock =
  | { type: "heading"; text: string }
  | { type: "text"; text: string }
  | { type: "list"; items: string[] }
  | { type: "table"; columns: { label: string; numeric?: boolean }[]; rows: string[][] };
export interface PdfInput { title: string; subtitle?: string; blocks: PdfBlock[]; footer: string }

const PAGE: [number, number] = [595.28, 841.89];
const MARGIN = 52;
const WIDTH = PAGE[0] - MARGIN * 2;
const INK = rgb(0.1, 0.1, 0.1);
const MUTED = rgb(0.42, 0.42, 0.42);
const LINE = rgb(0.87, 0.87, 0.87);

export async function buildPdf(input: PdfInput): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const supported = new Set(regular.getCharacterSet());
  // A fonte padrão não tem emoji nem setas: o que ela não desenha vira um equivalente ou sai.
  const clean = (text: string) => [...text.normalize("NFC").replace(/[\u00a0\u202f\t]/g, " ").replace(/\u2192/g, "->").replace(/\u2212/g, "-")]
    .filter((char) => char === "\n" || supported.has(char.codePointAt(0)!)).join("");
  doc.setTitle(input.title);
  doc.setCreator("Afterme");
  doc.setProducer("Afterme");
  doc.setLanguage("pt-BR");

  let page: PDFPage = doc.addPage(PAGE);
  let y = PAGE[1] - MARGIN;
  /** Garante espaço; devolve true quando abriu página nova. */
  const room = (height: number) => {
    if (y - height >= MARGIN + 18) return false;
    page = doc.addPage(PAGE);
    y = PAGE[1] - MARGIN;
    return true;
  };

  function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    const lines: string[] = [];
    for (const paragraph of clean(text).split("\n")) {
      let line = "";
      for (let word of paragraph.split(/ +/)) {
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= width) { line = candidate; continue; }
        if (line) lines.push(line);
        // Palavra maior que a linha (URL, código): quebra por caractere.
        while (word.length > 1 && font.widthOfTextAtSize(word, size) > width) {
          let cut = word.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > width) cut -= 1;
          lines.push(word.slice(0, cut));
          word = word.slice(cut);
        }
        line = word;
      }
      lines.push(line);
    }
    return lines;
  }

  function write(text: string, options: { font?: PDFFont; size?: number; color?: typeof INK; indent?: number; leading?: number } = {}) {
    const { font = regular, size = 10.5, color = INK, indent = 0, leading = size * 1.5 } = options;
    for (const line of wrap(text, font, size, WIDTH - indent)) {
      room(leading);
      page.drawText(line, { x: MARGIN + indent, y: y - size, size, font, color });
      y -= leading;
    }
  }

  function table(block: Extract<PdfBlock, { type: "table" }>) {
    const size = 9;
    const pad = 8;
    const leading = size * 1.35;
    const labels = block.columns.map((column) => column.label);
    const weights = block.columns.map((column, index) => Math.min(34, Math.max(column.label.length, ...block.rows.slice(0, 100).map((row) => (row[index] ?? "").length), 6)));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const widths = weights.map((weight) => (weight / total) * WIDTH);
    const maxLines = Math.floor((PAGE[1] - MARGIN * 2 - 80) / leading);
    const row = (cells: string[], header: boolean) => {
      const font = header ? bold : regular;
      const lines = widths.map((width, index) => wrap(cells[index] ?? "", font, size, width - pad).slice(0, maxLines));
      const height = Math.max(...lines.map((item) => item.length)) * leading + 7;
      if (room(height) && !header) row(labels, true);
      let x = MARGIN;
      lines.forEach((cell, index) => {
        cell.forEach((line, n) => page.drawText(line, {
          x: block.columns[index].numeric ? x + widths[index] - pad - font.widthOfTextAtSize(line, size) : x,
          y: y - size - 2 - n * leading, size, font, color: header ? MUTED : INK,
        }));
        x += widths[index];
      });
      y -= height;
      page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + WIDTH, y }, thickness: 0.5, color: LINE });
    };
    room(60);
    row(labels, true);
    block.rows.forEach((cells) => row(cells, false));
    y -= 12;
  }

  write(input.title, { font: bold, size: 19, leading: 25 });
  if (input.subtitle) write(input.subtitle, { size: 9.5, color: MUTED });
  y -= 12;
  for (const block of input.blocks) {
    if (block.type === "heading") {
      room(54);
      y -= 6;
      write(block.text, { font: bold, size: 12.5, leading: 20 });
    } else if (block.type === "text") {
      write(block.text);
      y -= 5;
    } else if (block.type === "table") table(block);
    else {
      for (const item of block.items) {
        room(16);
        page.drawText("\u2022", { x: MARGIN + 3, y: y - 10.5, size: 10.5, font: regular, color: MUTED });
        write(item, { indent: 15 });
      }
      y -= 5;
    }
  }

  const pages = doc.getPages();
  const [footer] = wrap(input.footer, regular, 8, WIDTH - 60);
  pages.forEach((item, index) => {
    const number = `${index + 1} de ${pages.length}`;
    item.drawText(footer ?? "", { x: MARGIN, y: 30, size: 8, font: regular, color: MUTED });
    item.drawText(number, { x: PAGE[0] - MARGIN - regular.widthOfTextAtSize(number, 8), y: 30, size: 8, font: regular, color: MUTED });
  });
  return Buffer.from(await doc.save());
}
