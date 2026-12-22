/**
 * Pure TypeScript styled OOXML (.xlsx) workbook generator with RTL Arabic support
 * and cohesive executive color palette (Navy, Slate, Soft Blue, Emerald, Amber, Dark Teal).
 */

import { sanitizeSpreadsheetValue } from './spreadsheetSecurity';
import { ensureXlsxFilename } from './xlsx';

/** Predefined cell style indices matching xl/styles.xml cellXfs */
export const XlsxStyle = {
  Default: 0,
  NavyBannerTitle: 1,
  SubtitleBanner: 2,
  NavyHeader: 3,
  EmeraldBannerTitle: 4,
  EmeraldHeader: 5,
  TextRight: 6,
  TextRightZebra: 7,
  TextCenter: 8,
  TextCenterZebra: 9,
  IntCenter: 10,
  IntCenterZebra: 11,
  CourseHighlightInt: 12,
  EmeraldHighlightInt: 13,
  MutedTextRight: 14,
  MutedTextCenter: 15,
  MutedIntCenter: 16,
  CourseTotalLabel: 17,
  CourseTotalInt: 18,
  EmeraldTotalLabel: 19,
  EmeraldTotalInt: 20,
  GrandTotalLabel: 21,
  GrandTotalInt: 22,
  SectionHeader: 23,
  BoldTextRight: 24,
  BoldIntCenter: 25,
  AmberTextRight: 26,
  AmberIntCenter: 27,
  EmeraldStatusCenter: 28,
  AmberStatusCenter: 29,
  BlueStatusCenter: 30,
  RoseStatusCenter: 31,
} as const;

export type XlsxStyleId = (typeof XlsxStyle)[keyof typeof XlsxStyle];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function colLetter(idx: number): string {
  let n = idx;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

class SharedStringsTable {
  private map = new Map<string, number>();
  private list: string[] = [];

  add(text: string): number {
    const existing = this.map.get(text);
    if (existing !== undefined) return existing;
    const index = this.list.length;
    this.map.set(text, index);
    this.list.push(text);
    return index;
  }

  toXml(): string {
    const items = this.list
      .map((s) => `<si><t xml:space="preserve">${escapeXml(s)}</t></si>`)
      .join('');
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${this.list.length}" uniqueCount="${this.list.length}">${items}</sst>`
    );
  }
}

function buildStylesXml(): string {
  // Fonts:
  // 0: Regular 11pt dark (#1E293B)
  // 1: Title 16pt bold white
  // 2: Subtitle 10pt navy-slate (#334155)
  // 3: Header 11pt bold white
  // 4: Bold 11pt dark (#0F172A)
  // 5: Bold 12pt white (Grand Total)
  // 6: Muted 10pt gray (#94A3B8) for 0-beneficiary rows
  // 7: Section header 12pt bold navy (#1B365D)
  // 8: Bold 11pt deep navy (#1E3A8A) for course highlight
  // 9: Bold 11pt deep emerald (#14532D) for emerald highlight
  // 10: Bold 11pt deep amber (#92400E) for warning/incomplete highlight
  // 11: Bold 11pt deep rose (#9F1239) for overdue highlight
  const fonts = `
    <fonts count="12">
      <font><sz val="11"/><color rgb="FF1E293B"/><name val="Calibri"/></font>
      <font><b/><sz val="16"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
      <font><sz val="10"/><color rgb="FF334155"/><name val="Calibri"/></font>
      <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
      <font><b/><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
      <font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
      <font><sz val="10"/><color rgb="FF94A3B8"/><name val="Calibri"/></font>
      <font><b/><sz val="12"/><color rgb="FF1B365D"/><name val="Calibri"/></font>
      <font><b/><sz val="11"/><color rgb="FF1E3A8A"/><name val="Calibri"/></font>
      <font><b/><sz val="11"/><color rgb="FF14532D"/><name val="Calibri"/></font>
      <font><b/><sz val="11"/><color rgb="FF92400E"/><name val="Calibri"/></font>
      <font><b/><sz val="11"/><color rgb="FF9F1239"/><name val="Calibri"/></font>
    </fonts>`;

  // Fills:
  // 0: none
  // 1: gray125 (required by Excel)
  // 2: Deep Navy #1B365D (Main banner & Courses header)
  // 3: Soft Slate #EEF2F7 (Subtitle)
  // 4: Deep Emerald #14532D (Committees banner & header)
  // 5: Soft Blue Accent #DBEAFE (Courses primary result col & subtotal)
  // 6: Soft Emerald Accent #DCFCE7 (Completed status & emerald subtotal)
  // 7: Soft Amber Accent #FEF3C7 (Incomplete/warning note)
  // 8: White #FFFFFF
  // 9: Very Light Gray #F8FAFC (Zebra / empty row)
  // 10: Dark Teal #0F4C5C (Grand total row)
  // 11: Section header soft #E2E8F0
  // 12: Soft Rose #FFE4E6 (Overdue / critical alert)
  const fills = `
    <fills count="13">
      <fill><patternFill patternType="none"/></fill>
      <fill><patternFill patternType="gray125"/></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FF1B365D"/></patternFill></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FFEEF2F7"/></patternFill></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FF14532D"/></patternFill></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FFDBEAFE"/></patternFill></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FF0F4C5C"/></patternFill></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/></patternFill></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FFFFE4E6"/></patternFill></fill>
    </fills>`;

  const borders = `
    <borders count="4">
      <border><left/><right/><top/><bottom/><diagonal/></border>
      <border>
        <left style="thin"><color rgb="FFCBD5E1"/></left>
        <right style="thin"><color rgb="FFCBD5E1"/></right>
        <top style="thin"><color rgb="FFCBD5E1"/></top>
        <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
        <diagonal/>
      </border>
      <border>
        <left style="thin"><color rgb="FF94A3B8"/></left>
        <right style="thin"><color rgb="FF94A3B8"/></right>
        <top style="medium"><color rgb="FF1B365D"/></top>
        <bottom style="double"><color rgb="FF1B365D"/></bottom>
        <diagonal/>
      </border>
      <border>
        <left style="thin"><color rgb="FF86EFAC"/></left>
        <right style="thin"><color rgb="FF86EFAC"/></right>
        <top style="medium"><color rgb="FF14532D"/></top>
        <bottom style="double"><color rgb="FF14532D"/></bottom>
        <diagonal/>
      </border>
    </borders>`;

  const xfs = `
    <cellXfs count="32">
      <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
      <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="1" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="0" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="0" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="0" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="0" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="3" fontId="0" fillId="8" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
      <xf numFmtId="3" fontId="0" fillId="9" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
      <xf numFmtId="3" fontId="8" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
      <xf numFmtId="3" fontId="9" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
      <xf numFmtId="0" fontId="6" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="6" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="3" fontId="6" fillId="9" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
      <xf numFmtId="0" fontId="4" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="3" fontId="8" fillId="5" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
      <xf numFmtId="0" fontId="4" fillId="6" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="3" fontId="9" fillId="6" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
      <xf numFmtId="0" fontId="5" fillId="10" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="3" fontId="5" fillId="10" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
      <xf numFmtId="0" fontId="7" fillId="11" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="4" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="3" fontId="4" fillId="8" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
      <xf numFmtId="0" fontId="10" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1" readingOrder="2"/></xf>
      <xf numFmtId="3" fontId="10" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
      <xf numFmtId="0" fontId="9" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="10" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="8" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
      <xf numFmtId="0" fontId="11" fillId="12" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
    </cellXfs>`;

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    fonts +
    fills +
    borders +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    xfs +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>'
  );
}

export interface StyledSheetOptions {
  colWidths: number[];
  freezeRow?: number;
  autofilter?: string;
  rtl?: boolean;
}

export class StyledSheet {
  private sst: SharedStringsTable;
  private colWidths: number[];
  private freezeRow: number;
  private autofilter?: string;
  private rtl: boolean;
  private rows = new Map<number, { height?: number; cells: Map<number, string> }>();
  private merges: string[] = [];

  constructor(sst: SharedStringsTable, options: StyledSheetOptions) {
    this.sst = sst;
    this.colWidths = options.colWidths;
    this.freezeRow = options.freezeRow ?? 0;
    this.autofilter = options.autofilter;
    this.rtl = options.rtl ?? true;
  }

  setRowHeight(row: number, height: number): void {
    const entry = this.rows.get(row) ?? { cells: new Map() };
    entry.height = height;
    this.rows.set(row, entry);
  }

  merge(ref: string): void {
    this.merges.push(ref);
  }

  private putCell(row: number, col: number, xml: string): void {
    const entry = this.rows.get(row) ?? { cells: new Map() };
    entry.cells.set(col, xml);
    this.rows.set(row, entry);
  }

  setText(row: number, col: number, value: string, style: XlsxStyleId = XlsxStyle.TextRight): void {
    const safe = String(sanitizeSpreadsheetValue(value) ?? '');
    const ref = `${colLetter(col)}${row}`;
    const idx = this.sst.add(safe);
    this.putCell(row, col, `<c r="${ref}" t="s" s="${style}"><v>${idx}</v></c>`);
  }

  setNumber(row: number, col: number, value: number, style: XlsxStyleId = XlsxStyle.IntCenter): void {
    const ref = `${colLetter(col)}${row}`;
    const num = Number.isFinite(value) ? value : 0;
    this.putCell(row, col, `<c r="${ref}" s="${style}"><v>${num}</v></c>`);
  }

  setEmpty(row: number, col: number, style: XlsxStyleId = XlsxStyle.Default): void {
    const ref = `${colLetter(col)}${row}`;
    this.putCell(row, col, `<c r="${ref}" s="${style}"/>`);
  }

  addBanner(row: number, colSpan: number, text: string, style: XlsxStyleId, height: number): void {
    this.setRowHeight(row, height);
    this.setText(row, 1, text, style);
    for (let c = 2; c <= colSpan; c++) {
      this.setEmpty(row, c, style);
    }
    if (colSpan > 1) {
      this.merge(`A${row}:${colLetter(colSpan)}${row}`);
    }
  }

  toXml(): string {
    const paneXml =
      this.freezeRow > 0
        ? `<pane ySplit="${this.freezeRow}" topLeftCell="A${this.freezeRow + 1}" activePane="bottomLeft" state="frozen"/>`
        : '';

    const colsXml =
      this.colWidths.length > 0
        ? '<cols>' +
          this.colWidths
            .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
            .join('') +
          '</cols>'
        : '';

    const sortedRowNums = Array.from(this.rows.keys()).sort((a, b) => a - b);
    const rowsXml = sortedRowNums
      .map((rowNum) => {
        const entry = this.rows.get(rowNum)!;
        const sortedCols = Array.from(entry.cells.keys()).sort((a, b) => a - b);
        const cellsXml = sortedCols.map((c) => entry.cells.get(c)!).join('');
        const htAttr = entry.height ? ` ht="${entry.height}" customHeight="1"` : '';
        return `<row r="${rowNum}"${htAttr}>${cellsXml}</row>`;
      })
      .join('');

    const mergesXml =
      this.merges.length > 0
        ? `<mergeCells count="${this.merges.length}">${this.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
        : '';

    const filterXml = this.autofilter ? `<autoFilter ref="${this.autofilter}"/>` : '';

    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews>' +
      `<sheetView tabSelected="0" rightToLeft="${this.rtl ? 1 : 0}" workbookViewId="0">${paneXml}</sheetView>` +
      '</sheetViews>' +
      '<sheetFormatPr defaultRowHeight="21"/>' +
      colsXml +
      `<sheetData>${rowsXml}</sheetData>` +
      filterXml +
      mergesXml +
      '</worksheet>'
    );
  }
}

// --- Minimal standards-compliant ZIP (STORE method) builder ---

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

function buildZip(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const checksum = crc32(data);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // compression: STORE
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // compression: STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra length
    cv.setUint16(32, 0, true); // comment length
    cv.setUint16(34, 0, true); // disk number
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true); // local header offset
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of localParts) {
    result.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    result.set(part, pos);
    pos += part.length;
  }
  result.set(eocd, pos);
  return result;
}

export class StyledWorkbook {
  private sst = new SharedStringsTable();
  private sheets: Array<{ name: string; sheet: StyledSheet }> = [];

  addSheet(name: string, options: StyledSheetOptions): StyledSheet {
    const cleanName = name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || `Sheet${this.sheets.length + 1}`;
    const sheet = new StyledSheet(this.sst, options);
    this.sheets.push({ name: cleanName, sheet });
    return sheet;
  }

  toUint8Array(): Uint8Array {
    const encoder = new TextEncoder();
    const entries: ZipEntry[] = [];

    const sheetOverrides = this.sheets
      .map(
        (_, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('');

    const contentTypes =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
      sheetOverrides +
      '</Types>';

    const rootRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    const wbSheetsXml = this.sheets
      .map(
        (s, i) =>
          `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
      )
      .join('');

    const workbookXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets>${wbSheetsXml}</sheets>` +
      '</workbook>';

    const wbRelsList = this.sheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join('');

    const stylesRid = this.sheets.length + 1;
    const sstRid = this.sheets.length + 2;

    const workbookRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      wbRelsList +
      `<Relationship Id="rId${stylesRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `<Relationship Id="rId${sstRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
      '</Relationships>';

    entries.push({ name: '[Content_Types].xml', data: encoder.encode(contentTypes) });
    entries.push({ name: '_rels/.rels', data: encoder.encode(rootRels) });
    entries.push({ name: 'xl/workbook.xml', data: encoder.encode(workbookXml) });
    entries.push({ name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRels) });
    entries.push({ name: 'xl/styles.xml', data: encoder.encode(buildStylesXml()) });
    entries.push({ name: 'xl/sharedStrings.xml', data: encoder.encode(this.sst.toXml()) });

    this.sheets.forEach((s, i) => {
      entries.push({
        name: `xl/worksheets/sheet${i + 1}.xml`,
        data: encoder.encode(s.sheet.toXml()),
      });
    });

    return buildZip(entries);
  }
}

export function downloadStyledXlsx(workbook: StyledWorkbook, filename: string): void {
  const bytes = workbook.toUint8Array();
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = ensureXlsxFilename(filename);
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
