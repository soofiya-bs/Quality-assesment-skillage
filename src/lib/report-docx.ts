/** The report as a Word file, which Google Docs opens (or converts) as an ordinary, fully editable document. */
import { AlignmentType, BorderStyle, Document, LevelFormat, Packer, Paragraph, Table, TableCell, TableRow, TextRun, VerticalAlign, WidthType, type IParagraphOptions } from "docx";
import { runs, type Block } from "./report";

const FONT = "Lexend";
/** A4 with 2.54 cm margins, in twentieths of a point. */
const PAGE = { width: 11906, height: 16838, margin: 1440 };
const TEXT_WIDTH = PAGE.width - 2 * PAGE.margin;

const text = (s: string, opts: { size?: number; bold?: boolean; color?: string } = {}) =>
  runs(s).map((r) => new TextRun({ text: r.text, bold: opts.bold || r.bold, font: FONT, size: opts.size ?? 21, color: opts.color }));

function blockToDocx(b: Block): (Paragraph | Table)[] {
  const p = (s: string, o: IParagraphOptions & { size?: number; bold?: boolean; color?: string }) => {
    const { size, bold, color, ...rest } = o;
    return new Paragraph({ ...rest, children: text(s, { size, bold, color }) });
  };
  switch (b.kind) {
    case "title":
      return [p(b.text, { size: 34, bold: true, alignment: AlignmentType.CENTER, spacing: { after: 80 } })];
    case "date":
      return [p(b.text, { size: 22, bold: true, color: "999999", alignment: AlignmentType.RIGHT })];
    case "rule":
      return [new Paragraph({ children: [], spacing: { after: 240 }, border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: "888888", space: 1 } } })];
    case "heading":
      return [p(b.text, { size: 25, bold: true, keepNext: true, spacing: { before: 200, after: 120 } })];
    case "text":
      return [p(b.text, { alignment: b.justify ? AlignmentType.JUSTIFIED : AlignmentType.LEFT, keepNext: b.gap, spacing: { before: b.gap ? 420 : 100, after: 100, line: 300 } })];
    case "bullets":
      return b.items.map((x) => p(x, { numbering: { reference: "dots", level: 0 }, spacing: { after: 50, line: 290 } }));
    case "table": {
      const widths = b.widths.map((w) => Math.round((w / 100) * TEXT_WIDTH));
      const line = { style: BorderStyle.SINGLE, size: 8, color: "000000" };
      const row = (cells: string[], head: boolean) =>
        new TableRow({
          tableHeader: head,
          cantSplit: true,
          children: cells.map(
            (c, i) =>
              new TableCell({
                width: { size: widths[i], type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                margins: { top: 90, bottom: 90, left: 110, right: 110 },
                borders: { top: line, bottom: line, left: line, right: line },
                children: [p(c, { bold: head, size: head ? 22 : 20, alignment: head || b.center?.includes(i) ? AlignmentType.CENTER : AlignmentType.LEFT })],
              }),
          ),
        });
      return [new Table({ width: { size: widths.reduce((x, y) => x + y, 0), type: WidthType.DXA }, columnWidths: widths, rows: [row(b.head, true), ...b.rows.map((r) => row(r, false))] })];
    }
  }
}

export function reportDocument(blocks: Block[], title: string): Document {
  return new Document({
    title,
    creator: "Skillage Academy",
    styles: { default: { document: { run: { font: FONT, size: 21 } } } },
    numbering: {
      config: [{ reference: "dots", levels: [{ level: 0, format: LevelFormat.BULLET, text: "●", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 270 } }, run: { size: 14 } } }] }],
    },
    sections: [{ properties: { page: { size: { width: PAGE.width, height: PAGE.height }, margin: { top: PAGE.margin, bottom: PAGE.margin, left: PAGE.margin, right: PAGE.margin } } }, children: blocks.flatMap(blockToDocx) }],
  });
}

export const reportBlob = (blocks: Block[], title: string) => Packer.toBlob(reportDocument(blocks, title));
