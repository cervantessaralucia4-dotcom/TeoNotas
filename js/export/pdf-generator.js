/**
 * Generador nativo de documentos PDF 1.4 vectoriales 100% offline (TeoNotas 2.0 — Fase 9).
 * Soporta WinAnsiEncoding (acentos y caracteres españoles), negritas, cursivas, subrayados,
 * listas con viñetas/numeradas, paginación automática, portada opcional, numeración de páginas
 * y enlaces interactivos a jw.org (Traducción del Nuevo Mundo, revisión de 2019).
 */

import { formatExportDateHuman, prepareNoteForExport } from './export-helpers.js';

const PAGE_W = 595.28; // A4 ancho en puntos
const PAGE_H = 841.89; // A4 alto en puntos
const MARGIN_X = 48;
const TOP_Y = PAGE_H - 58;
const BOTTOM_Y = 54;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

// Paleta de identidad visual TeoNotas (tema claro editorial para impresión)
const COLOR_PRIMARY = '0.149 0.231 0.341';   // #263B57
const COLOR_ACCENT = '0.769 0.604 0.384';    // #C49A62
const COLOR_TEXT = '0.125 0.161 0.220';      // #202938
const COLOR_MUTED = '0.420 0.482 0.569';     // #6B7B91
const COLOR_BORDER = '0.880 0.900 0.930';    // #E0E6ED
const COLOR_SOFT_BG = '0.969 0.973 0.980';   // #F7F8FA

// Mapa Windows-1252 (0x80-0x9F) para WinAnsiEncoding de fuentes PDF Type1 estándar
const CP1252_EXTENDED = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85,
  0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a,
  0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92,
  0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c,
  0x017e: 0x9e, 0x0178: 0x9f
};

/**
 * Codifica cualquier texto a bytes WinAnsi (cp1252), manteniendo tildes, ñ, Ñ, ¿, ¡, «, », — y •.
 */
function encodeWinAnsiBytes(str) {
  const clean = String(str || '').replace(/[\r\t]/g, ' ');
  const out = [];
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    if (code >= 0x20 && code <= 0x7e) {
      out.push(code);
    } else if (code >= 0xa0 && code <= 0xff) {
      out.push(code);
    } else if (CP1252_EXTENDED[code] !== undefined) {
      out.push(CP1252_EXTENDED[code]);
    } else {
      // Fallback seguro de carácter fuera de cp1252 para no corromper el stream PDF
      const folded = clean[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const fCode = folded.charCodeAt(0);
      out.push(fCode >= 0x20 && fCode <= 0x7e ? fCode : 0x3f);
    }
  }
  return out;
}

function toPdfLiteralString(str) {
  const bytes = encodeWinAnsiBytes(str);
  let res = '(';
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    if (b === 0x28 || b === 0x29 || b === 0x5c) {
      res += `\\${String.fromCharCode(b)}`;
    } else if (b < 0x20 || b > 0x7e) {
      res += `\\${b.toString(8).padStart(3, '0')}`;
    } else {
      res += String.fromCharCode(b);
    }
  }
  res += ')';
  return res;
}

function escapePdfAsciiUri(uri) {
  return String(uri || '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Estimación precisa de ancho de glifos para Type1 Helvetica.
 */
function charWidthFactor(ch, isBold = false) {
  const c = ch;
  if (c === ' ') return isBold ? 0.30 : 0.28;
  if ('iIl|!.,;:\'\`'.includes(c)) return 0.26;
  if ('fjrt()[]{}'.includes(c)) return 0.34;
  if ('sckvzxy-¿¡'.includes(c)) return isBold ? 0.50 : 0.47;
  if ('mwMW@%—•«»'.includes(c)) return isBold ? 0.84 : 0.78;
  if (c >= 'A' && c <= 'Z') return isBold ? 0.72 : 0.67;
  if (c >= '0' && c <= '9') return 0.56;
  return isBold ? 0.58 : 0.54;
}

function measureTextWidth(text, fontSize, isBold = false) {
  let w = 0;
  for (let i = 0; i < text.length; i += 1) {
    w += charWidthFactor(text[i], isBold) * fontSize;
  }
  return w;
}

function getFontResourceName({ bold = false, italic = false } = {}) {
  if (bold && italic) return 'F4';
  if (bold) return 'F2';
  if (italic) return 'F3';
  return 'F1';
}

/**
 * Ajusta runs estilizados a líneas de ancho máximo `maxWidth`, rompiendo palabras muy largas si es necesario.
 */
function wrapStyledRuns(runs, maxWidth, fontSize) {
  const tokens = [];
  runs.forEach((run) => {
    const parts = String(run.text || '').split(/(\s+)/);
    parts.forEach((part) => {
      if (!part) return;
      tokens.push({
        text: part,
        bold: Boolean(run.bold),
        italic: Boolean(run.italic),
        underline: Boolean(run.underline)
      });
    });
  });

  const lines = [];
  let currentLine = [];
  let currentWidth = 0;

  const pushLine = () => {
    // Recortar espacios finales en cada línea
    while (currentLine.length > 0 && /^\s+$/.test(currentLine[currentLine.length - 1].text)) {
      currentLine.pop();
    }
    lines.push(currentLine);
    currentLine = [];
    currentWidth = 0;
  };

  tokens.forEach((tok) => {
    const isSpace = /^\s+$/.test(tok.text);
    if (isSpace && currentLine.length === 0) return;

    const w = measureTextWidth(tok.text, fontSize, tok.bold);
    if (currentWidth + w <= maxWidth) {
      currentLine.push(tok);
      currentWidth += w;
      return;
    }

    if (!isSpace && w > maxWidth) {
      // Dividir token muy largo (ej. URL larga o palabra extensa)
      if (currentLine.length > 0) pushLine();
      let slice = '';
      for (const ch of tok.text) {
        const nextSlice = slice + ch;
        if (measureTextWidth(nextSlice, fontSize, tok.bold) > maxWidth && slice) {
          currentLine.push({ ...tok, text: slice });
          pushLine();
          slice = ch;
        } else {
          slice = nextSlice;
        }
      }
      if (slice) {
        currentLine.push({ ...tok, text: slice });
        currentWidth = measureTextWidth(slice, fontSize, tok.bold);
      }
      return;
    }

    pushLine();
    if (!isSpace) {
      currentLine.push(tok);
      currentWidth = w;
    }
  });

  if (currentLine.length > 0 || lines.length === 0) {
    pushLine();
  }

  return lines;
}

class PdfDocumentBuilder {
  constructor({ exportDateLabel }) {
    this.pages = [];
    this.currentPage = null;
    this.y = TOP_Y;
    this.exportDateLabel = exportDateLabel;
    this.hasCoverPage = false;
  }

  newPage({ isCover = false } = {}) {
    const page = {
      isCover,
      commands: [],
      links: []
    };
    this.pages.push(page);
    this.currentPage = page;
    this.y = TOP_Y;
    if (isCover) this.hasCoverPage = true;
    return page;
  }

  ensureSpace(requiredPt) {
    if (!this.currentPage || this.y - requiredPt < BOTTOM_Y) {
      this.newPage();
      return true;
    }
    return false;
  }

  cmd(line) {
    this.currentPage.commands.push(line);
  }

  drawRect(x, y, w, h, { fillRgb = null, strokeRgb = null, lineWidth = 0.6 } = {}) {
    this.cmd('q');
    this.cmd(`${lineWidth} w`);
    if (fillRgb) this.cmd(`${fillRgb} rg`);
    if (strokeRgb) this.cmd(`${strokeRgb} RG`);
    this.cmd(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`);
    if (fillRgb && strokeRgb) this.cmd('B');
    else if (fillRgb) this.cmd('f');
    else this.cmd('S');
    this.cmd('Q');
  }

  drawLine(x1, y1, x2, y2, { strokeRgb = COLOR_BORDER, lineWidth = 0.7 } = {}) {
    this.cmd(`q ${lineWidth} w ${strokeRgb} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`);
  }

  drawTextAt(text, x, y, { fontSize = 10, bold = false, italic = false, underline = false, colorRgb = COLOR_TEXT } = {}) {
    const fontKey = getFontResourceName({ bold, italic });
    this.cmd(`BT /${fontKey} ${fontSize} Tf ${colorRgb} rg ${x.toFixed(2)} ${y.toFixed(2)} Td ${toPdfLiteralString(text)} Tj ET`);
    if (underline) {
      const w = measureTextWidth(text, fontSize, bold);
      this.drawLine(x, y - 1.6, x + w, y - 1.6, { strokeRgb: colorRgb, lineWidth: 0.6 });
    }
  }

  drawParagraph(runs, { x = MARGIN_X, maxWidth = CONTENT_W, fontSize = 10.2, leading = 15, colorRgb = COLOR_TEXT, prefix = '', prefixBold = false } = {}) {
    let textX = x;
    let effectiveWidth = maxWidth;
    if (prefix) {
      const prefixW = Math.max(16, measureTextWidth(`${prefix} `, fontSize, prefixBold));
      textX = x + prefixW;
      effectiveWidth = Math.max(80, maxWidth - prefixW);
    }

    const lines = wrapStyledRuns(runs, effectiveWidth, fontSize);
    lines.forEach((lineRuns, lineIdx) => {
      this.ensureSpace(leading + 2);
      if (lineIdx === 0 && prefix) {
        this.drawTextAt(prefix, x, this.y, { fontSize, bold: prefixBold, colorRgb: COLOR_PRIMARY });
      }
      let cursorX = textX;
      lineRuns.forEach((run) => {
        this.drawTextAt(run.text, cursorX, this.y, {
          fontSize,
          bold: run.bold,
          italic: run.italic,
          underline: run.underline,
          colorRgb
        });
        cursorX += measureTextWidth(run.text, fontSize, run.bold);
      });
      this.y -= leading;
    });
  }

  addLinkAnnotation(x, y, w, h, uri) {
    if (!uri) return;
    this.currentPage.links.push({
      rect: [x, y - 2, x + w, y + h],
      uri
    });
  }

  drawCoverPage({ title, subtitle, noteCount }) {
    this.newPage({ isCover: true });
    // Franja superior de identidad TeoNotas
    this.drawRect(MARGIN_X, PAGE_H - 96, CONTENT_W, 4, { fillRgb: COLOR_ACCENT });
    this.drawTextAt('TEONOTAS 2.0 · CUADERNO DE APUNTES Y ESTUDIO', MARGIN_X, PAGE_H - 122, {
      fontSize: 9.5,
      bold: true,
      colorRgb: COLOR_ACCENT
    });

    this.y = PAGE_H - 185;
    this.drawParagraph([{ text: title, bold: true }], {
      x: MARGIN_X,
      maxWidth: CONTENT_W,
      fontSize: 24,
      leading: 30,
      colorRgb: COLOR_PRIMARY
    });

    if (subtitle) {
      this.y -= 6;
      this.drawParagraph([{ text: subtitle }], {
        x: MARGIN_X,
        maxWidth: CONTENT_W,
        fontSize: 12,
        leading: 17,
        colorRgb: COLOR_MUTED
      });
    }

    this.y -= 24;
    this.drawRect(MARGIN_X, this.y - 68, CONTENT_W, 74, { fillRgb: COLOR_SOFT_BG, strokeRgb: COLOR_BORDER });
    this.drawTextAt(`Notas incluidas: ${noteCount}`, MARGIN_X + 16, this.y - 20, {
      fontSize: 11,
      bold: true,
      colorRgb: COLOR_PRIMARY
    });
    this.drawTextAt(`Fecha de exportación: ${this.exportDateLabel}`, MARGIN_X + 16, this.y - 38, {
      fontSize: 10,
      colorRgb: COLOR_TEXT
    });
    this.drawTextAt('Referencias bíblicas identificadas para la Traducción del Nuevo Mundo (rev. 2019 · jw.org)', MARGIN_X + 16, this.y - 56, {
      fontSize: 9,
      italic: true,
      colorRgb: COLOR_MUTED
    });

    this.drawLine(MARGIN_X, 96, PAGE_W - MARGIN_X, 96, { strokeRgb: COLOR_BORDER, lineWidth: 0.7 });
    this.drawTextAt('Documento generado localmente en el dispositivo sin conexión ni servidores externos.', MARGIN_X, 78, {
      fontSize: 8.5,
      colorRgb: COLOR_MUTED
    });
  }

  drawSectionHeading(label) {
    this.ensureSpace(34);
    this.y -= 6;
    this.drawTextAt(label.toUpperCase(), MARGIN_X, this.y, {
      fontSize: 8.8,
      bold: true,
      colorRgb: COLOR_PRIMARY
    });
    this.drawLine(MARGIN_X, this.y - 4, MARGIN_X + 140, this.y - 4, { strokeRgb: COLOR_ACCENT, lineWidth: 1.0 });
    this.y -= 17;
  }

  finalizePdfBytes() {
    const totalPages = this.pages.length;

    // Agregar encabezados y pies de página con numeración a cada página no portada
    this.pages.forEach((page, idx) => {
      if (!page.isCover) {
        page.commands.unshift(
          `BT /F2 8.5 Tf ${COLOR_MUTED} rg ${MARGIN_X.toFixed(2)} ${(PAGE_H - 34).toFixed(2)} Td ${toPdfLiteralString('TeoNotas 2.0')} Tj ET`,
          `BT /F1 8.5 Tf ${COLOR_MUTED} rg ${(PAGE_W - MARGIN_X - 150).toFixed(2)} ${(PAGE_H - 34).toFixed(2)} Td ${toPdfLiteralString(`Exportado: ${this.exportDateLabel}`)} Tj ET`,
          `q 0.5 w ${COLOR_BORDER} RG ${MARGIN_X.toFixed(2)} ${(PAGE_H - 42).toFixed(2)} m ${(PAGE_W - MARGIN_X).toFixed(2)} ${(PAGE_H - 42).toFixed(2)} l S Q`
        );
      }

      const footerLabel = `Página ${idx + 1} de ${totalPages}`;
      const footerW = measureTextWidth(footerLabel, 8.5, false);
      page.commands.push(
        `q 0.5 w ${COLOR_BORDER} RG ${MARGIN_X.toFixed(2)} ${(BOTTOM_Y - 12).toFixed(2)} m ${(PAGE_W - MARGIN_X).toFixed(2)} ${(BOTTOM_Y - 12).toFixed(2)} l S Q`,
        `BT /F1 8.5 Tf ${COLOR_MUTED} rg ${(PAGE_W - MARGIN_X - footerW).toFixed(2)} ${(BOTTOM_Y - 25).toFixed(2)} Td ${toPdfLiteralString(footerLabel)} Tj ET`
      );
    });

    // Construcción de objetos PDF 1.4
    // 1: Catalog, 2: Pages, 3..6: Type1 Fonts (WinAnsiEncoding), luego Content + Annot + Page por página
    const objects = [];
    const addObject = (bodyStr) => {
      objects.push(bodyStr);
      return objects.length; // 1-based object ID
    };

    addObject(''); // placeholder 1: Catalog
    addObject(''); // placeholder 2: Pages
    const f1Id = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2Id = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const f3Id = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');
    const f4Id = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique /Encoding /WinAnsiEncoding >>');

    const pageObjIds = [];
    this.pages.forEach((page) => {
      const streamData = page.commands.join('\n');
      const contentObjId = addObject(
        `<< /Length ${streamData.length} >>\nstream\n${streamData}\nendstream`
      );

      const annotIds = [];
      page.links.forEach((lnk) => {
        const [rx1, ry1, rx2, ry2] = lnk.rect.map((n) => n.toFixed(2));
        const annotId = addObject(
          `<< /Type /Annot /Subtype /Link /Rect [${rx1} ${ry1} ${rx2} ${ry2}] /Border [0 0 0] /A << /S /URI /URI (${escapePdfAsciiUri(lnk.uri)}) >> >>`
        );
        annotIds.push(annotId);
      });

      const annotsEntry = annotIds.length > 0 ? `/Annots [${annotIds.map((id) => `${id} 0 R`).join(' ')}]` : '';
      const pageObjId = addObject(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R /F3 ${f3Id} 0 R /F4 ${f4Id} 0 R >> >> ${annotsEntry} /Contents ${contentObjId} 0 R >>`
      );
      pageObjIds.push(pageObjId);
    });

    objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
    objects[1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`;

    // Ensamblaje binario exacto de bytes ASCII/Latin1 para mantener offsets xref 100% precisos
    const chunks = [];
    let byteOffset = 0;
    const offsets = [0];

    const appendAscii = (str) => {
      const arr = new Uint8Array(str.length);
      for (let i = 0; i < str.length; i += 1) {
        arr[i] = str.charCodeAt(i) & 0xff;
      }
      chunks.push(arr);
      byteOffset += arr.length;
    };

    appendAscii('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    objects.forEach((body, idx) => {
      offsets.push(byteOffset);
      appendAscii(`${idx + 1} 0 obj\n${body}\nendobj\n`);
    });

    const xrefStart = byteOffset;
    appendAscii(`xref\n0 ${objects.length + 1}\n`);
    appendAscii('0000000000 65535 f \n');
    for (let i = 1; i <= objects.length; i += 1) {
      appendAscii(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }

    appendAscii(
      `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
    );

    const out = new Uint8Array(byteOffset);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    return out;
  }
}

/**
 * Genera el documento PDF completo para una nota o una colección de notas.
 */
export function generateNotesPdf({
  notes = [],
  foldersMap = null,
  categoriesMap = null,
  includeCover = true,
  includeTaxonomy = true,
  detailMode = 'full',
  scopeTitle = 'Biblioteca de notas',
  filename = 'TeoNotas.pdf'
} = {}) {
  const preparedNotes = notes.map((n) => prepareNoteForExport(n, { foldersMap, categoriesMap, includeTaxonomy }));
  const builder = new PdfDocumentBuilder({ exportDateLabel: formatExportDateHuman(new Date()) });

  if (includeCover) {
    builder.drawCoverPage({
      title: preparedNotes.length === 1 ? preparedNotes[0].title : scopeTitle,
      subtitle:
        preparedNotes.length === 1
          ? `${preparedNotes[0].meetingTypeLabel}${preparedNotes[0].meetingDateFormatted ? ` · ${preparedNotes[0].meetingDateFormatted}` : ''}`
          : 'Compilación de apuntes de reuniones, discursos y estudio personal',
      noteCount: preparedNotes.length
    });
  }

  const isSummaryOnly = detailMode === 'summary';

  preparedNotes.forEach((n, noteIdx) => {
    // Iniciar cada nota en página nueva si venimos de portada o de otra nota previa
    if (includeCover || noteIdx > 0 || !builder.currentPage) {
      builder.newPage();
    }

    // Cabecera de nota
    builder.drawTextAt(n.meetingTypeLabel.toUpperCase(), MARGIN_X, builder.y, {
      fontSize: 8.8,
      bold: true,
      colorRgb: COLOR_ACCENT
    });
    builder.y -= 16;

    builder.drawParagraph([{ text: n.title, bold: true }], {
      x: MARGIN_X,
      maxWidth: CONTENT_W,
      fontSize: 17,
      leading: 22,
      colorRgb: COLOR_PRIMARY
    });

    const metaParts = [];
    if (n.meetingDateFormatted) metaParts.push(`Fecha: ${n.meetingDateFormatted}`);
    if (n.speaker) metaParts.push(`Expositor: ${n.speaker}`);
    if (n.location) metaParts.push(`Ubicación: ${n.location}`);
    if (n.isFavorite) metaParts.push('Favorita');

    if (metaParts.length > 0) {
      builder.y -= 2;
      builder.drawParagraph([{ text: metaParts.join('   ·   ') }], {
        x: MARGIN_X,
        maxWidth: CONTENT_W,
        fontSize: 9.2,
        leading: 13.5,
        colorRgb: COLOR_MUTED
      });
    }

    if (includeTaxonomy) {
      const taxParts = [`Carpeta: ${n.folderName || 'Sin carpeta'}`];
      if (n.categories.length > 0) taxParts.push(`Categorías: ${n.categories.join(', ')}`);
      if (n.tags.length > 0) taxParts.push(`Etiquetas: ${n.tags.map((t) => `#${t}`).join(', ')}`);
      builder.drawParagraph([{ text: taxParts.join('   |   ') }], {
        x: MARGIN_X,
        maxWidth: CONTENT_W,
        fontSize: 8.8,
        leading: 13,
        colorRgb: COLOR_MUTED
      });
    }

    builder.y -= 4;
    builder.drawLine(MARGIN_X, builder.y, PAGE_W - MARGIN_X, builder.y, { strokeRgb: COLOR_BORDER, lineWidth: 0.8 });
    builder.y -= 14;

    // Texto bíblico principal
    if (n.mainBibleRef || n.mainBibleText) {
      builder.drawSectionHeading('Texto bíblico principal');
      if (n.mainBibleRef) {
        builder.drawParagraph([{ text: `${n.mainBibleRef} (Traducción del Nuevo Mundo, rev. 2019)`, bold: true }], {
          x: MARGIN_X,
          maxWidth: CONTENT_W,
          fontSize: 10.5,
          leading: 15,
          colorRgb: COLOR_PRIMARY
        });
      }
      if (n.mainBibleText && !isSummaryOnly) {
        builder.drawParagraph([{ text: n.mainBibleText, italic: true }], {
          x: MARGIN_X + 8,
          maxWidth: CONTENT_W - 8,
          fontSize: 10,
          leading: 14.5,
          colorRgb: COLOR_TEXT
        });
      }
      builder.y -= 6;
    }

    // Desarrollo de la nota
    if (!isSummaryOnly && n.contentBlocks.length > 0) {
      builder.drawSectionHeading('Desarrollo');
      n.contentBlocks.forEach((block) => {
        const prefix = block.type === 'bullet'
          ? '•'
          : (block.type === 'numbered' ? `${block.listIndex || 1}.` : '');
        builder.drawParagraph(block.runs, {
          x: prefix ? MARGIN_X + 10 : MARGIN_X,
          maxWidth: prefix ? CONTENT_W - 10 : CONTENT_W,
          fontSize: 10.2,
          leading: 15,
          colorRgb: COLOR_TEXT,
          prefix,
          prefixBold: block.type === 'numbered'
        });
        builder.y -= 3;
      });
      builder.y -= 4;
    }

    // Resumen
    if (n.summary) {
      builder.drawSectionHeading('Resumen');
      n.summary.split(/\r?\n/).forEach((line) => {
        if (!line.trim()) {
          builder.y -= 6;
          return;
        }
        builder.drawParagraph([{ text: line }], {
          x: MARGIN_X,
          maxWidth: CONTENT_W,
          fontSize: 10,
          leading: 14.5,
          colorRgb: COLOR_TEXT
        });
      });
      builder.y -= 6;
    }

    // Aplicación personal
    if (!isSummaryOnly && n.personalApplication) {
      builder.drawSectionHeading('Aplicación personal');
      n.personalApplication.split(/\r?\n/).forEach((line) => {
        if (!line.trim()) {
          builder.y -= 6;
          return;
        }
        builder.drawParagraph([{ text: line }], {
          x: MARGIN_X,
          maxWidth: CONTENT_W,
          fontSize: 10,
          leading: 14.5,
          colorRgb: COLOR_TEXT
        });
      });
      builder.y -= 6;
    }

    // Referencias bíblicas (sin copiar pasajes completos de jw.org; con enlaces oficiales)
    if (n.bibleLinks.length > 0) {
      builder.drawSectionHeading('Referencias bíblicas (Traducción del Nuevo Mundo, revisión de 2019)');
      n.bibleLinks.forEach((lnk) => {
        builder.ensureSpace(16);
        const label = `• ${lnk.canonicalRef}  (consultar en jw.org)`;
        const linkW = Math.min(CONTENT_W, measureTextWidth(label, 9.5, false));
        builder.drawTextAt(label, MARGIN_X + 6, builder.y, {
          fontSize: 9.5,
          underline: true,
          colorRgb: COLOR_PRIMARY
        });
        builder.addLinkAnnotation(MARGIN_X + 6, builder.y, linkW, 12, lnk.url);
        builder.y -= 14;
      });
    }
  });

  const bytes = builder.finalizePdfBytes();
  const mimeType = 'application/pdf';
  const blob = typeof Blob !== 'undefined' ? new Blob([bytes], { type: mimeType }) : null;

  return {
    bytes,
    blob,
    filename,
    mimeType,
    pageCount: builder.pages.length,
    noteCount: preparedNotes.length
  };
}
