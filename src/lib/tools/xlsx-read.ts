// Reads an Excel workbook (.xlsx / .xlsm) in the browser and turns one sheet into CSV text.
//
// An .xlsx file is a zip archive of XML files. This reads the zip directly, inflates the
// parts it needs with the browser's built-in DecompressionStream, and parses the XML with
// DOMParser. Doing it by hand avoids adding a spreadsheet library to the project.
//
// Browser only: it relies on DOMParser and DecompressionStream.

export interface SheetResult {
  /** The chosen sheet's rows as CSV text, header row first. */
  csv: string;
  sheetName: string;
  /** How many sheets the workbook has. Only the first one with data is read. */
  sheetCount: number;
  rows: number;
  columns: number;
}

export class WorkbookError extends Error {}

const MAX_PART_BYTES = 40_000_000; // Refuse absurdly large parts (a "zip bomb").

/* ------------------------------------------------------------------ */
/* Zip                                                                 */
/* ------------------------------------------------------------------ */

interface ZipEntry {
  method: number;
  compressedSize: number;
  size: number;
  headerOffset: number;
}

function readDirectory(view: DataView): Map<string, ZipEntry> {
  // The "end of central directory" record sits at the end of the file, before an optional comment.
  let end = -1;
  for (let i = view.byteLength - 22; i >= Math.max(0, view.byteLength - 66_000); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new WorkbookError("This does not look like an Excel workbook.");

  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const entries = new Map<string, ZipEntry>();

  for (let i = 0; i < count; i++) {
    if (offset + 46 > view.byteLength || view.getUint32(offset, true) !== 0x02014b50) break;
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const name = decoder.decode(new Uint8Array(view.buffer, offset + 46, nameLength));
    entries.set(name, {
      method: view.getUint16(offset + 10, true),
      compressedSize: view.getUint32(offset + 20, true),
      size: view.getUint32(offset + 24, true),
      headerOffset: view.getUint32(offset + 42, true),
    });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function readPart(view: DataView, entries: Map<string, ZipEntry>, name: string): Promise<string | null> {
  const entry = entries.get(name);
  if (!entry) return null;
  if (entry.size > MAX_PART_BYTES) throw new WorkbookError("This workbook is too large to read.");

  const local = entry.headerOffset;
  if (view.getUint32(local, true) !== 0x04034b50) throw new WorkbookError("The workbook file is damaged.");
  const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
  const bytes = (view.buffer as ArrayBuffer).slice(start, start + entry.compressedSize);

  if (entry.method === 0) return new TextDecoder().decode(bytes);
  if (entry.method !== 8) throw new WorkbookError("This workbook uses a compression method that cannot be read.");
  if (typeof DecompressionStream === "undefined") {
    throw new WorkbookError("This browser cannot open Excel files. Save the sheet as CSV and attach that.");
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).text();
}

/* ------------------------------------------------------------------ */
/* Workbook XML                                                        */
/* ------------------------------------------------------------------ */

const parseXml = (xml: string) => new DOMParser().parseFromString(xml, "application/xml");

/** Elements by tag name, whatever namespace prefix the file uses. */
const all = (node: Document | Element, tag: string) => Array.from(node.getElementsByTagNameNS("*", tag));

/** Built-in number formats that show a date or time. */
const BUILT_IN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);

type CellKind = "date" | "percent" | "plain";

/** For each cell style, whether numbers with that style are dates, percentages or ordinary numbers. */
function readStyles(xml: string | null): CellKind[] {
  if (!xml) return [];
  const doc = parseXml(xml);
  const custom = new Map<number, string>();
  for (const format of all(doc, "numFmt")) {
    custom.set(Number(format.getAttribute("numFmtId")), format.getAttribute("formatCode") ?? "");
  }
  const cellXfs = all(doc, "cellXfs")[0];
  if (!cellXfs) return [];

  return all(cellXfs, "xf").map((xf): CellKind => {
    const id = Number(xf.getAttribute("numFmtId") ?? 0);
    if (id === 9 || id === 10) return "percent";
    if (BUILT_IN_DATE_FORMATS.has(id)) return "date";
    const code = custom.get(id);
    if (!code) return "plain";
    // Ignore quoted text and [colour]/[condition] sections, then look for date or time letters.
    const bare = code.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, "");
    if (/%/.test(bare)) return "percent";
    return /[dmyhs]/i.test(bare) && !/general/i.test(bare) ? "date" : "plain";
  });
}

function readSharedStrings(xml: string | null): string[] {
  if (!xml) return [];
  return all(parseXml(xml), "si").map((item) =>
    // Rich text is split into runs; phonetic guides (rPh) are not part of the visible text.
    all(item, "t")
      .filter((text) => text.parentElement?.localName !== "rPh")
      .map((text) => text.textContent ?? "")
      .join(""),
  );
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Excel stores dates as days since 30 Dec 1899 (or 1 Jan 1904 in old Mac workbooks). */
function serialToText(serial: number, date1904: boolean): string {
  const days = Math.floor(serial);
  const dayFraction = serial - days;
  const minutes = Math.round(dayFraction * 24 * 60);
  const time = `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
  if (days === 0 && dayFraction > 0) return time; // A time of day with no date.

  const date = new Date(Date.UTC(1899, 11, 30) + (days + (date1904 ? 1462 : 0)) * 86_400_000);
  const day = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  return minutes > 0 ? `${day} ${time}` : day;
}

/** Removes floating-point noise such as 0.30000000000000004. */
const tidyNumber = (value: number) => String(Number(value.toPrecision(12)));

/** "B7" → 1 (zero-based column index). */
function columnIndex(reference: string): number {
  let index = 0;
  for (const char of reference) {
    const code = char.charCodeAt(0);
    if (code < 65 || code > 90) break;
    index = index * 26 + (code - 64);
  }
  return index - 1;
}

function readSheet(xml: string, strings: string[], styles: CellKind[], date1904: boolean): string[][] {
  const grid: string[][] = [];
  for (const row of all(parseXml(xml), "row")) {
    const cells: string[] = [];
    let next = 0;
    for (const cell of all(row, "c")) {
      const reference = cell.getAttribute("r");
      const column = reference ? columnIndex(reference) : next;
      next = column + 1;
      if (column < 0 || column > 2000) continue;

      const type = cell.getAttribute("t");
      const raw = all(cell, "v")[0]?.textContent ?? "";
      let text = "";
      if (type === "s") text = strings[Number(raw)] ?? "";
      else if (type === "inlineStr") text = all(cell, "t").map((node) => node.textContent ?? "").join("");
      else if (type === "b") text = raw === "1" ? "TRUE" : "FALSE";
      else if (type === "e") text = ""; // #N/A, #DIV/0! and other errors are treated as blank.
      else if (type === "str" || type === "d") text = raw;
      else if (raw !== "") {
        const number = Number(raw);
        const kind = styles[Number(cell.getAttribute("s") ?? -1)] ?? "plain";
        if (!Number.isFinite(number)) text = raw;
        else if (kind === "date") text = serialToText(number, date1904);
        else if (kind === "percent") text = `${Number((number * 100).toFixed(4))}%`;
        else text = tidyNumber(number);
      }
      cells[column] = text.trim();
    }
    grid.push(Array.from(cells, (value) => value ?? ""));
  }
  return grid;
}

const csvField = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

/** Reads the first sheet that has data. `maxRows` caps how many data rows are kept. */
export async function readWorkbook(buffer: ArrayBuffer, maxRows: number): Promise<SheetResult> {
  const view = new DataView(buffer);
  const entries = readDirectory(view);

  const workbookXml = await readPart(view, entries, "xl/workbook.xml");
  if (!workbookXml) {
    throw new WorkbookError("No workbook was found in this file. Old .xls files need saving as .xlsx or CSV first.");
  }
  const workbook = parseXml(workbookXml);
  const date1904 = /^(1|true)$/i.test(all(workbook, "workbookPr")[0]?.getAttribute("date1904") ?? "");

  // Sheet name → file path, through the workbook's relationship table.
  const targets = new Map<string, string>();
  const relsXml = await readPart(view, entries, "xl/_rels/workbook.xml.rels");
  if (relsXml) {
    for (const relation of all(parseXml(relsXml), "Relationship")) {
      const target = relation.getAttribute("Target") ?? "";
      targets.set(relation.getAttribute("Id") ?? "", target.startsWith("/") ? target.slice(1) : `xl/${target}`);
    }
  }
  const sheets = all(workbook, "sheet").map((sheet, index) => {
    const relationId = sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ?? sheet.getAttribute("r:id") ?? "";
    return { name: sheet.getAttribute("name") ?? `Sheet${index + 1}`, path: targets.get(relationId) ?? `xl/worksheets/sheet${index + 1}.xml` };
  });
  if (sheets.length === 0) throw new WorkbookError("This workbook has no sheets.");

  const strings = readSharedStrings(await readPart(view, entries, "xl/sharedStrings.xml"));
  const styles = readStyles(await readPart(view, entries, "xl/styles.xml"));

  for (const sheet of sheets) {
    const xml = await readPart(view, entries, sheet.path);
    if (!xml) continue;

    // Drop blank rows, then treat the first remaining row as the header.
    const grid = readSheet(xml, strings, styles, date1904).filter((row) => row.some((value) => value !== ""));
    if (grid.length < 2) continue;

    const width = Math.max(...grid.map((row) => row.length));
    const keep = Array.from({ length: width }, (_, column) => grid.some((row) => (row[column] ?? "") !== ""));
    const table = grid
      .slice(0, maxRows + 1)
      .map((row) => keep.flatMap((used, column) => (used ? [row[column] ?? ""] : [])));

    return {
      csv: table.map((row) => row.map(csvField).join(",")).join("\n"),
      sheetName: sheet.name,
      sheetCount: sheets.length,
      rows: grid.length - 1,
      columns: table[0].length,
    };
  }
  throw new WorkbookError("No sheet in this workbook has a header row followed by data rows.");
}
