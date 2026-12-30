/**
 * Utilidades compartidas de exportación PDF y Excel (TeoNotas 2.0 — Fase 9).
 * Normaliza nombres de archivo, resuelve alcances, valida notas y parsea HTML enriquecido de forma segura.
 */

import { getMeetingTypeMeta } from '../core/meeting-types.js';
import { formatShortDate, sanitizeRichHtml, stripHtml } from '../core/sanitize.js';
import { findBibleReferences } from '../bible/reference-parser.js';
import { buildJwOrgReferenceUrl, TNM_EDITIONS } from '../bible/tnm-service.js';

export const MAX_EXPORT_NOTES_LIMIT = 500;
export const MAX_EXPORT_TEXT_BYTES = 18 * 1024 * 1024; // 18 MB de contenido texto

const HTML_ENTITIES = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  '#039': "'",
  '#39': "'",
  laquo: '«',
  raquo: '»',
  mdash: '—',
  ndash: '–',
  bull: '•',
  hellip: '…'
};

export function decodeHtmlEntities(text) {
  return String(text || '').replace(/&(#x?[0-9a-f]+|[a-z0-9#]+);/gi, (match, code) => {
    const lower = code.toLowerCase();
    if (HTML_ENTITIES[lower]) return HTML_ENTITIES[lower];
    if (lower.startsWith('#x')) {
      const cp = parseInt(lower.slice(2), 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : match;
    }
    if (lower.startsWith('#')) {
      const cp = parseInt(lower.slice(1), 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : match;
    }
    return match;
  });
}

/**
 * Convierte el HTML enriquecido del editor (sanitizado) en una lista estructurada de bloques
 * con runs estilizados ({ text, bold, italic, underline }) sin ejecutar HTML ni scripts.
 */
export function parseRichHtmlToBlocks(rawHtml) {
  const safeHtml = sanitizeRichHtml(rawHtml || '');
  if (!safeHtml.trim()) return [];

  const blocks = [];

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(`<div>${safeHtml}</div>`, 'text/html');
    const root = doc.body.firstElementChild;
    if (root) {
      let currentInlineRuns = [];

      const flushInline = (type = 'paragraph', listIndex = null) => {
        const joined = currentInlineRuns.map((r) => r.text).join('');
        if (joined.trim() || blocks.length > 0) {
          // Dividir por saltos explícitos \n dentro de runs
          const lineGroups = splitRunsByNewline(currentInlineRuns);
          lineGroups.forEach((runs, idx) => {
            const lineText = runs.map((r) => r.text).join('');
            if (lineText.trim() || lineGroups.length > 1) {
              blocks.push({
                type: idx === 0 ? type : 'paragraph',
                listIndex: idx === 0 ? listIndex : null,
                runs
              });
            }
          });
        }
        currentInlineRuns = [];
      };

      const walkInline = (node, style) => {
        if (!node) return;
        if (node.nodeType === 3) {
          const val = node.nodeValue || '';
          if (val) currentInlineRuns.push({ text: val, ...style });
          return;
        }
        if (node.nodeType !== 1) return;
        const tag = node.tagName.toLowerCase();
        if (tag === 'br') {
          currentInlineRuns.push({ text: '\n', ...style });
          return;
        }
        const nextStyle = {
          bold: style.bold || tag === 'b' || tag === 'strong' || tag === 'h2' || tag === 'h3',
          italic: style.italic || tag === 'i' || tag === 'em' || tag === 'blockquote',
          underline: style.underline || tag === 'u'
        };
        Array.from(node.childNodes).forEach((child) => walkInline(child, nextStyle));
      };

      const walkBlock = (container) => {
        Array.from(container.childNodes).forEach((node) => {
          if (node.nodeType === 3) {
            const txt = node.nodeValue || '';
            if (txt.trim()) {
              currentInlineRuns.push({ text: txt, bold: false, italic: false, underline: false });
            }
            return;
          }
          if (node.nodeType !== 1) return;
          const tag = node.tagName.toLowerCase();

          if (tag === 'ul' || tag === 'ol') {
            if (currentInlineRuns.length) flushInline('paragraph');
            const items = Array.from(node.children).filter((el) => el.tagName.toLowerCase() === 'li');
            items.forEach((li, idx) => {
              currentInlineRuns = [];
              walkInline(li, { bold: false, italic: false, underline: false });
              flushInline(tag === 'ol' ? 'numbered' : 'bullet', idx + 1);
            });
            return;
          }

          if (tag === 'p' || tag === 'div' || tag === 'blockquote' || tag === 'h2' || tag === 'h3') {
            if (currentInlineRuns.length) flushInline('paragraph');
            const hasNestedBlock = Array.from(node.children).some((c) =>
              ['p', 'div', 'ul', 'ol', 'blockquote'].includes(c.tagName.toLowerCase())
            );
            if (hasNestedBlock) {
              walkBlock(node);
            } else {
              walkInline(node, {
                bold: tag === 'h2' || tag === 'h3',
                italic: tag === 'blockquote',
                underline: false
              });
              flushInline('paragraph');
            }
            return;
          }

          walkInline(node, { bold: false, italic: false, underline: false });
        });
      };

      walkBlock(root);
      if (currentInlineRuns.length) flushInline('paragraph');
      return blocks;
    }
  }

  // Parser estructurado sin DOM (para Node / tests / fallback)
  let normalized = safeHtml
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*\/(p|div|h2|h3|blockquote)\s*>/gi, '\n</$1>\n')
    .replace(/<\s*(p|div|h2|h3|blockquote)[^>]*>/gi, '\n<$1>');

  // Convertir listas <ol> y <ul> con marcadores internos seguros
  normalized = normalized.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner) => {
    let i = 0;
    return inner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (__, liBody) => {
      i += 1;
      return `\n__OL_ITEM_${i}__${liBody}\n`;
    });
  });

  normalized = normalized.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner) =>
    inner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (__, liBody) => `\n__UL_ITEM__${liBody}\n`)
  );

  normalized = normalized.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, liBody) => `\n__UL_ITEM__${liBody}\n`);

  const rawLines = normalized.split(/\r?\n/);
  rawLines.forEach((rawLine) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    let type = 'paragraph';
    let listIndex = null;
    let body = trimmed;

    const olMatch = body.match(/^__OL_ITEM_(\d+)__([\s\S]*)$/);
    if (olMatch) {
      type = 'numbered';
      listIndex = parseInt(olMatch[1], 10);
      body = olMatch[2];
    } else if (body.startsWith('__UL_ITEM__')) {
      type = 'bullet';
      body = body.slice('__UL_ITEM__'.length);
    }

    const runs = tokenizeInlineTags(body);
    if (runs.some((r) => r.text.trim())) {
      blocks.push({ type, listIndex, runs });
    }
  });

  return blocks;
}

function splitRunsByNewline(runs) {
  const groups = [[]];
  runs.forEach((run) => {
    const parts = String(run.text || '').split('\n');
    parts.forEach((part, idx) => {
      if (idx > 0) groups.push([]);
      if (part) {
        groups[groups.length - 1].push({ ...run, text: part });
      }
    });
  });
  return groups;
}

function tokenizeInlineTags(fragment) {
  const runs = [];
  const styleStack = { bold: 0, italic: 0, underline: 0 };
  const tokenRe = /(<\/?(?:b|strong|i|em|u|h2|h3|blockquote)[^>]*>|<[^>]+>|[^<]+)/gi;
  let m;

  while ((m = tokenRe.exec(fragment)) !== null) {
    const token = m[0];
    if (token.startsWith('<')) {
      const tagMatch = token.match(/^<\s*(\/?)\s*([a-z0-9-]+)/i);
      if (!tagMatch) continue;
      const isClose = Boolean(tagMatch[1]);
      const tag = tagMatch[2].toLowerCase();
      const delta = isClose ? -1 : 1;

      if (tag === 'b' || tag === 'strong' || tag === 'h2' || tag === 'h3') {
        styleStack.bold = Math.max(0, styleStack.bold + delta);
      } else if (tag === 'i' || tag === 'em' || tag === 'blockquote') {
        styleStack.italic = Math.max(0, styleStack.italic + delta);
      } else if (tag === 'u') {
        styleStack.underline = Math.max(0, styleStack.underline + delta);
      }
    } else {
      const decoded = decodeHtmlEntities(token);
      if (decoded) {
        runs.push({
          text: decoded,
          bold: styleStack.bold > 0,
          italic: styleStack.italic > 0,
          underline: styleStack.underline > 0
        });
      }
    }
  }

  return runs;
}

/**
 * Convierte HTML de una nota en texto plano legible preservando saltos de línea y listas (ideal para Excel).
 */
export function richHtmlToReadableText(rawHtml) {
  const blocks = parseRichHtmlToBlocks(rawHtml);
  if (blocks.length === 0) {
    return decodeHtmlEntities(stripHtml(rawHtml || ''));
  }

  return blocks
    .map((block) => {
      const text = block.runs.map((r) => r.text).join('').trim();
      if (!text) return '';
      if (block.type === 'bullet') return `• ${text}`;
      if (block.type === 'numbered') return `${block.listIndex || 1}. ${text}`;
      return text;
    })
    .filter(Boolean)
    .join('\n');
}

/**
 * Prepara datos normalizados e inmutables para exportar una nota sin alterar el original.
 */
export function prepareNoteForExport(note, { foldersMap, categoriesMap, includeTaxonomy = true } = {}) {
  const typeMeta = getMeetingTypeMeta(note.meetingType);
  const title = (note.title || '').trim() || 'Nota sin título';
  const folderObj = foldersMap && note.folderId ? foldersMap.get(note.folderId) : null;
  const folderName = folderObj ? folderObj.name : 'Sin carpeta';

  const categoryNames = includeTaxonomy
    ? (note.categoryIds || []).map((cid) => categoriesMap?.get(cid)?.name).filter(Boolean)
    : [];
  const tags = includeTaxonomy ? [...(note.tags || [])] : [];

  const mainRef = (note.mainBibleText?.ref || '').trim();
  const mainText = (note.mainBibleText?.text || '').trim();
  const contentBlocks = parseRichHtmlToBlocks(note.content || '');
  const contentPlain = richHtmlToReadableText(note.content || '');
  const summary = (note.summary || '').trim();
  const personalApplication = (note.personalApplication || '').trim();

  // Detectar referencias bíblicas desde texto base, contenido, resumen y aplicación (sin copiar textos externos)
  const combinedSource = [
    mainRef,
    contentPlain,
    summary,
    personalApplication,
    ...(note.references || [])
  ]
    .filter(Boolean)
    .join(' ; ');

  const detected = findBibleReferences(combinedSource);
  const linksMap = new Map();
  detected
    .filter((r) => r.valid && r.book)
    .forEach((r) => {
      if (!linksMap.has(r.canonicalRef)) {
        const verseStart = r.verses?.[0] || null;
        const verseEnd = r.verses?.length > 1 ? r.verses[r.verses.length - 1] : null;
        linksMap.set(r.canonicalRef, {
          canonicalRef: r.canonicalRef,
          url: buildJwOrgReferenceUrl({
            bookId: r.book.id,
            chapter: r.chapter,
            verseStart,
            verseEnd,
            edition: 'nwt'
          })
        });
      }
    });

  (note.references || []).forEach((refStr) => {
    const clean = String(refStr || '').trim();
    if (clean && !linksMap.has(clean)) {
      linksMap.set(clean, { canonicalRef: clean, url: TNM_EDITIONS.nwt.indexUrl });
    }
  });

  return {
    id: note.id,
    title,
    meetingDate: note.meetingDate || '',
    meetingDateFormatted: formatShortDate(note.meetingDate),
    meetingType: note.meetingType || 'fin_semana',
    meetingTypeLabel: typeMeta.label,
    meetingTypeShort: typeMeta.shortLabel,
    speaker: (note.speaker || '').trim(),
    location: (note.location || '').trim(),
    mainBibleRef: mainRef,
    mainBibleText: mainText,
    contentBlocks,
    contentPlain,
    summary,
    personalApplication,
    bibleLinks: Array.from(linksMap.values()),
    referencesText: Array.from(linksMap.keys()).join('; '),
    folderName: includeTaxonomy ? folderName : '',
    categories: categoryNames,
    categoriesText: categoryNames.join(', '),
    tags,
    tagsText: tags.map((t) => `#${t}`).join(', '),
    isFavorite: Boolean(note.isFavorite),
    createdAt: note.createdAt || '',
    updatedAt: note.updatedAt || ''
  };
}

export function sanitizeFilenameSegment(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/[^a-zA-Z0-9._ -]+/g, ' ')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

export function sanitizeFullFilename(rawName, format) {
  const ext = format === 'xlsx' ? '.xlsx' : '.pdf';
  const baseRaw = String(rawName || '').trim().replace(/\.(pdf|xlsx)$/i, '');
  const safeBase = sanitizeFilenameSegment(baseRaw) || 'TeoNotas_Exportacion';
  return `${safeBase}${ext}`;
}

export function formatExportDateSlug(date = new Date()) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function formatExportDateHuman(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    }).format(date);
  } catch {
    return formatExportDateSlug(date);
  }
}

/**
 * Construye un nombre de archivo descriptivo automáticamente según el contexto de exportación.
 */
export function buildDefaultFilename({ scope, scopeLabel = '', format = 'pdf', notes = [] } = {}) {
  const ext = format === 'xlsx' ? '.xlsx' : '.pdf';
  const dateSlug = formatExportDateSlug(new Date());

  if (scope === 'single' && notes.length === 1) {
    const n = notes[0];
    const hint = (n.mainBibleText?.ref || n.title || 'Nota').trim();
    const seg = sanitizeFilenameSegment(hint) || 'Nota';
    return `TeoNotas_${seg}_${dateSlug}${ext}`;
  }

  if (scope === 'favorites') {
    return `TeoNotas_Favoritos${ext}`;
  }

  if ((scope === 'folder' || scope === 'category') && scopeLabel) {
    const seg = sanitizeFilenameSegment(scopeLabel) || 'Coleccion';
    return `TeoNotas_${seg}${ext}`;
  }

  if (scope === 'selected') {
    return `TeoNotas_Seleccion_${notes.length}_notas_${dateSlug}${ext}`;
  }

  if (scope === 'visible') {
    return `TeoNotas_Filtradas_${dateSlug}${ext}`;
  }

  return `TeoNotas_Biblioteca_${dateSlug}${ext}`;
}

/**
 * Resuelve la lista exacta de notas a exportar según el alcance elegido.
 */
export function resolveExportSelection({
  scope = 'all',
  noteId = null,
  selectedIds = [],
  visibleNotes = [],
  folderId = null,
  categoryId = null,
  notesRepo,
  collectionsRepo
}) {
  const allNotes = notesRepo.listNotes().data;
  const folders = collectionsRepo?.listFolders() || [];
  const categories = collectionsRepo?.listCategories() || [];

  const foldersMap = new Map(folders.map((f) => [f.id, f]));
  const categoriesMap = new Map(categories.map((c) => [c.id, c]));

  let notes = [];
  let scopeTitle = 'Biblioteca de notas';
  let scopeLabel = '';

  switch (scope) {
    case 'single': {
      const target = allNotes.find((n) => n.id === noteId);
      notes = target ? [target] : [];
      scopeTitle = target?.title?.trim() || 'Nota individual';
      scopeLabel = target?.mainBibleText?.ref || target?.title || 'Nota';
      break;
    }
    case 'selected': {
      const set = new Set(selectedIds);
      notes = allNotes.filter((n) => set.has(n.id));
      scopeTitle = `Notas seleccionadas (${notes.length})`;
      scopeLabel = 'Seleccion';
      break;
    }
    case 'visible': {
      notes = [...(visibleNotes || [])];
      scopeTitle = `Notas filtradas (${notes.length})`;
      scopeLabel = 'Filtradas';
      break;
    }
    case 'favorites': {
      notes = allNotes.filter((n) => n.isFavorite);
      scopeTitle = 'Notas favoritas';
      scopeLabel = 'Favoritos';
      break;
    }
    case 'folder': {
      if (folderId === 'unassigned' || folderId === '') {
        notes = allNotes.filter((n) => !n.folderId);
        scopeTitle = 'Carpeta: Sin carpeta';
        scopeLabel = 'Sin_carpeta';
      } else {
        const f = foldersMap.get(folderId);
        notes = allNotes.filter((n) => n.folderId === folderId);
        scopeTitle = f ? `Carpeta: ${f.name}` : 'Carpeta';
        scopeLabel = f?.name || 'Carpeta';
      }
      break;
    }
    case 'category': {
      const c = categoriesMap.get(categoryId);
      notes = allNotes.filter((n) => (n.categoryIds || []).includes(categoryId));
      scopeTitle = c ? `Categoría: ${c.name}` : 'Categoría';
      scopeLabel = c?.name || 'Categoria';
      break;
    }
    case 'all':
    default: {
      notes = allNotes;
      scopeTitle = 'Todas las notas';
      scopeLabel = 'Biblioteca';
      break;
    }
  }

  return {
    notes,
    foldersMap,
    categoriesMap,
    scopeTitle,
    scopeLabel
  };
}

/**
 * Valida reglas de seguridad, formato y límites antes de construir PDF o Excel.
 */
export function validateExportPayload({ notes, format }) {
  if (!['pdf', 'xlsx'].includes(format)) {
    return { ok: false, error: 'El formato seleccionado no es compatible. Elige PDF o Excel (.xlsx).' };
  }

  if (!Array.isArray(notes) || notes.length === 0) {
    return { ok: false, error: 'No hay notas disponibles para exportar en esta selección.' };
  }

  if (notes.length > MAX_EXPORT_NOTES_LIMIT) {
    return {
      ok: false,
      error: `La selección supera el límite seguro de ${MAX_EXPORT_NOTES_LIMIT} notas por archivo. Filtra por carpeta o categoría.`
    };
  }

  let estimatedBytes = 0;
  let hasAnyContent = false;

  for (const n of notes) {
    const chunk = `${n.title || ''}${n.content || ''}${n.summary || ''}${n.personalApplication || ''}${n.mainBibleText?.ref || ''}`;
    estimatedBytes += chunk.length * 2;
    if (chunk.trim().length > 0) hasAnyContent = true;
  }

  if (!hasAnyContent) {
    return {
      ok: false,
      error: 'La nota seleccionada está completamente vacía. Escribe contenido antes de exportarla.'
    };
  }

  if (estimatedBytes > MAX_EXPORT_TEXT_BYTES) {
    return {
      ok: false,
      error: 'El volumen de texto es demasiado grande para exportarlo en un único archivo estable.'
    };
  }

  return { ok: true, error: null };
}
