/**
 * Generador nativo de libros Excel (.xlsx · ECMA-376 OOXML) 100% offline.
 * Crea la hoja principal "Notas" con encabezados destacados, primera fila inmovilizada,
 * filtros automáticos, formato numérico de fechas y ajuste de texto largo.
 * Para una nota individual agrega también una hoja "Detalle" organizada verticalmente.
 *
 * TeoNotas 2.0 — Fase 9.
 */

import { buildZipArchive } from './zip-store.js';
import { prepareNoteForExport } from './export-helpers.js';

const EXCEL_COLUMNS = [
  { header: 'ID', width: 22 },
  { header: 'Título', width: 32 },
  { header: 'Fecha de reunión', width: 16 },
  { header: 'Tipo de reunión', width: 24 },
  { header: 'Predicador', width: 22 },
  { header: 'Ubicación', width: 20 },
  { header: 'Texto bíblico principal', width: 26 },
  { header: 'Desarrollo', width: 52 },
  { header: 'Resumen', width: 38 },
  { header: 'Aplicación personal', width: 38 },
  { header: 'Referencias bíblicas', width: 30 },
  { header: 'Categorías', width: 24 },
  { header: 'Etiquetas', width: 24 },
  { header: 'Favorito', width: 12 },
  { header: 'Fecha de creación', width: 20 },
  { header: 'Última modificación', width: 20 }
];

function stripIllegalXmlChars(str) {
  // XML 1.0 permite solo #x9, #xA, #xD, [#x20-#xD7FF], [#xE000-#xFFFD]
  return String(str ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
}

function escapeXml(str) {
  return stripIllegalXmlChars(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetters(zeroIdx) {
  let n = zeroIdx + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

/**
 * Convierte una fecha YYYY-MM-DD o ISO a número serial de Excel (epoch 1899-12-30).
 */
function toExcelDateSerial(dateInput, dateOnly = false) {
  if (!dateInput) return null;
  let d;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(dateInput).trim())) {
    const [y, m, day] = String(dateInput).trim().split('-').map(Number);
    d = new Date(Date.UTC(y, m - 1, day, 0, 0, 0));
  } else {
    d = new Date(dateInput);
  }
  if (Number.isNaN(d.getTime())) return null;

  const epochUtc = Date.UTC(1899, 11, 30, 0, 0, 0);
  const utcMs = dateOnly
    ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0)
    : d.getTime() - d.getTimezoneOffset() * 60000;
  const serial = (utcMs - epochUtc) / 86400000;
  return dateOnly ? Math.round(serial) : Number(serial.toFixed(6));
}

function inlineTextCellXml(ref, text, styleId = 1) {
  const safe = stripIllegalXmlChars(text);
  const needsPreserve = /^\s|\s$|\n/.test(safe);
  const spaceAttr = needsPreserve ? ' xml:space="preserve"' : '';
  return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t${spaceAttr}>${escapeXml(safe)}</t></is></c>`;
}

function numberCellXml(ref, num, styleId = 2) {
  return `<c r="${ref}" s="${styleId}"><v>${num}</v></c>`;
}

function dateOrTextCellXml(ref, dateValue, dateOnly = false) {
  const serial = toExcelDateSerial(dateValue, dateOnly);
  if (serial === null) {
    return inlineTextCellXml(ref, dateValue || '', 1);
  }
  // style 2 = yyyy-mm-dd, style 3 = yyyy-mm-dd hh:mm
  return numberCellXml(ref, serial, dateOnly ? 2 : 3);
}

function buildNotesWorksheetXml(preparedNotes, { detailMode = 'full', includeTaxonomy = true } = {}) {
  const colsXml = EXCEL_COLUMNS.map(
    (col, i) => `<col min="${i + 1}" max="${i + 1}" width="${col.width}" customWidth="1"/>`
  ).join('');

  const rowsXml = [];

  // Fila 1: encabezados (style 4)
  const headerCells = EXCEL_COLUMNS.map((col, colIdx) =>
    inlineTextCellXml(`${colIndexToLetters(colIdx)}1`, col.header, 4)
  ).join('');
  rowsXml.push(`<row r="1" ht="26" customHeight="1">${headerCells}</row>`);

  // Filas de datos
  preparedNotes.forEach((n, idx) => {
    const rowNum = idx + 2;
    const isSummaryOnly = detailMode === 'summary';
    const baseScripture = n.mainBibleRef
      ? (n.mainBibleText && !isSummaryOnly ? `${n.mainBibleRef} — ${n.mainBibleText}` : n.mainBibleRef)
      : '';
    const refsDisplay = n.referencesText ? `${n.referencesText} (TNM rev. 2019)` : '';

    const values = [
      { type: 'str', val: n.id, style: 1 },
      { type: 'str', val: n.title, style: 5 },
      { type: 'dateOnly', val: n.meetingDate },
      { type: 'str', val: n.meetingTypeLabel, style: 1 },
      { type: 'str', val: n.speaker, style: 1 },
      { type: 'str', val: n.location, style: 1 },
      { type: 'str', val: baseScripture, style: 1 },
      { type: 'str', val: isSummaryOnly ? '(Modo resumido: omitido)' : n.contentPlain, style: 1 },
      { type: 'str', val: n.summary, style: 1 },
      { type: 'str', val: isSummaryOnly ? '(Modo resumido: omitido)' : n.personalApplication, style: 1 },
      { type: 'str', val: refsDisplay, style: 1 },
      { type: 'str', val: includeTaxonomy ? n.categoriesText : '', style: 1 },
      { type: 'str', val: includeTaxonomy ? n.tagsText : '', style: 1 },
      { type: 'str', val: n.isFavorite ? 'Sí' : 'No', style: 1 },
      { type: 'dateTime', val: n.createdAt },
      { type: 'dateTime', val: n.updatedAt }
    ];

    const cellsXml = values
      .map((cell, colIdx) => {
        const ref = `${colIndexToLetters(colIdx)}${rowNum}`;
        if (cell.type === 'dateOnly') return dateOrTextCellXml(ref, cell.val, true);
        if (cell.type === 'dateTime') return dateOrTextCellXml(ref, cell.val, false);
        return inlineTextCellXml(ref, cell.val, cell.style);
      })
      .join('');

    rowsXml.push(`<row r="${rowNum}">${cellsXml}</row>`);
  });

  const lastRow = preparedNotes.length + 1;
  const lastColLetter = colIndexToLetters(EXCEL_COLUMNS.length - 1);

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml.join('')}</sheetData>
  <autoFilter ref="A1:${lastColLetter}${lastRow}"/>
</worksheet>`;
}

/**
 * Hoja vertical legible cuando se exporta una nota individual.
 */
function buildSingleDetailWorksheetXml(n, { detailMode = 'full', includeTaxonomy = true } = {}) {
  const isSummaryOnly = detailMode === 'summary';
  const rows = [
    ['Campo', 'Valor'],
    ['ID', n.id],
    ['Título', n.title],
    ['Fecha de reunión', n.meetingDateFormatted || n.meetingDate || '—'],
    ['Tipo de reunión', n.meetingTypeLabel],
    ['Predicador / Expositor', n.speaker || '—'],
    ['Ubicación', n.location || '—'],
    ['Texto bíblico principal', n.mainBibleRef ? (n.mainBibleText ? `${n.mainBibleRef} — ${n.mainBibleText}` : n.mainBibleRef) : '—'],
    ['Desarrollo', isSummaryOnly ? '(Modo resumido)' : (n.contentPlain || '—')],
    ['Resumen', n.summary || '—'],
    ['Aplicación personal', isSummaryOnly ? '(Modo resumido)' : (n.personalApplication || '—')],
    ['Referencias bíblicas (TNM rev. 2019)', n.referencesText || '—'],
    ['Carpeta', includeTaxonomy ? (n.folderName || 'Sin carpeta') : '—'],
    ['Categorías', includeTaxonomy ? (n.categoriesText || '—') : '—'],
    ['Etiquetas', includeTaxonomy ? (n.tagsText || '—') : '—'],
    ['Favorito', n.isFavorite ? 'Sí' : 'No'],
    ['Fecha de creación', n.createdAt || '—'],
    ['Última modificación', n.updatedAt || '—']
  ];

  const rowsXml = rows
    .map((pair, idx) => {
      const r = idx + 1;
      const isHeader = idx === 0;
      const sA = isHeader ? 4 : 5;
      const sB = isHeader ? 4 : 1;
      return `<row r="${r}">${inlineTextCellXml(`A${r}`, pair[0], sA)}${inlineTextCellXml(`B${r}`, pair[1], sB)}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>
    <col min="1" max="1" width="32" customWidth="1"/>
    <col min="2" max="2" width="76" customWidth="1"/>
  </cols>
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
}

function buildStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="yyyy-mm-dd"/>
    <numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm"/>
  </numFmts>
  <fonts count="3">
    <font><sz val="11"/><color rgb="FF202938"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF263B57"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF263B57"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE5E9EF"/></left>
      <right style="thin"><color rgb="FFE5E9EF"/></right>
      <top style="thin"><color rgb="FFE5E9EF"/></top>
      <bottom style="thin"><color rgb="FFE5E9EF"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="6">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" horizontal="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" horizontal="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="left" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;
}

/**
 * Genera el binario OOXML .xlsx completo a partir de las notas seleccionadas.
 */
export function generateNotesXlsx({
  notes = [],
  foldersMap = null,
  categoriesMap = null,
  includeTaxonomy = true,
  detailMode = 'full',
  filename = 'TeoNotas.xlsx'
} = {}) {
  const preparedNotes = notes.map((n) => prepareNoteForExport(n, { foldersMap, categoriesMap, includeTaxonomy }));
  const hasDetailSheet = preparedNotes.length === 1;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  ${hasDetailSheet ? '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' : ''}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Notas" sheetId="1" r:id="rId1"/>
    ${hasDetailSheet ? '<sheet name="Detalle" sheetId="2" r:id="rId2"/>' : ''}
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  ${hasDetailSheet ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' : ''}
  <Relationship Id="${hasDetailSheet ? 'rId3' : 'rId2'}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const entries = [
    { path: '[Content_Types].xml', content: contentTypesXml },
    { path: '_rels/.rels', content: rootRelsXml },
    { path: 'xl/workbook.xml', content: workbookXml },
    { path: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { path: 'xl/styles.xml', content: buildStylesXml() },
    { path: 'xl/worksheets/sheet1.xml', content: buildNotesWorksheetXml(preparedNotes, { detailMode, includeTaxonomy }) }
  ];

  if (hasDetailSheet) {
    entries.push({
      path: 'xl/worksheets/sheet2.xml',
      content: buildSingleDetailWorksheetXml(preparedNotes[0], { detailMode, includeTaxonomy })
    });
  }

  const bytes = buildZipArchive(entries);
  const mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const blob = typeof Blob !== 'undefined' ? new Blob([bytes], { type: mimeType }) : null;

  return {
    bytes,
    blob,
    filename,
    mimeType,
    noteCount: preparedNotes.length,
    sheets: hasDetailSheet ? ['Notas', 'Detalle'] : ['Notas']
  };
}
