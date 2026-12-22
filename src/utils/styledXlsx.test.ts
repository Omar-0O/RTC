import { describe, expect, it } from 'vitest';
import { read, utils } from '@e965/xlsx';
import { StyledWorkbook, XlsxStyle, colLetter } from './styledXlsx';

describe('styledXlsx', () => {
  it('converts column numbers to Excel letters', () => {
    expect(colLetter(1)).toBe('A');
    expect(colLetter(26)).toBe('Z');
    expect(colLetter(27)).toBe('AA');
  });

  it('generates a valid styled RTL OOXML workbook readable by SheetJS', () => {
    const wb = new StyledWorkbook();
    const sheet = wb.addSheet('الملخص التنفيذي', {
      colWidths: [40, 20],
      freezeRow: 3,
      autofilter: 'A3:B4',
      rtl: true,
    });

    sheet.addBanner(1, 2, 'تقارير كورسات المهندسين', XlsxStyle.NavyBannerTitle, 32);
    sheet.addBanner(2, 2, 'ملخص المستفيدين والمحاضرات', XlsxStyle.SubtitleBanner, 22);
    sheet.setText(3, 1, 'المؤشر', XlsxStyle.NavyHeader);
    sheet.setText(3, 2, 'القيمة', XlsxStyle.NavyHeader);
    sheet.setText(4, 1, 'إجمالي المستفيدين', XlsxStyle.BoldTextRight);
    sheet.setNumber(4, 2, 1250, XlsxStyle.CourseHighlightInt);
    sheet.setText(5, 1, '=SUM(A1)', XlsxStyle.TextRight);

    const bytes = wb.toUint8Array();
    const text = new TextDecoder().decode(bytes);

    // Check embedded executive colors & RTL flag in XML
    expect(text).toContain('FF1B365D');
    expect(text).toContain('FFDBEAFE');
    expect(text).toContain('FFDCFCE7');
    expect(text).toContain('FFFEF3C7');
    expect(text).toContain('FF0F4C5C');
    expect(text).toContain('rightToLeft="1"');

    // Parse back using @e965/xlsx to verify ZIP + OOXML validity
    const parsed = read(bytes, { type: 'array' });
    expect(parsed.SheetNames).toEqual(['الملخص التنفيذي']);
    const rows = utils.sheet_to_json<(string | number)[]>(parsed.Sheets['الملخص التنفيذي'], { header: 1 });
    expect(rows[0][0]).toBe('تقارير كورسات المهندسين');
    expect(rows[3]).toEqual(['إجمالي المستفيدين', 1250]);
    // Formula injection must be neutralized
    expect(rows[4][0]).toBe("'=SUM(A1)");
  });
});
