/**
 * Servicio oficial de enlace y configuración para la Traducción del Nuevo Mundo (jw.org).
 * No descarga ni redistribuye el texto completo; enlaza directamente a la fuente oficial
 * respetando los términos de uso y derechos de autor.
 */

import { getBookById, getVerseCount } from './bible-catalog.js';
import { formatCanonicalReference } from './reference-normalizer.js';
import { validateBibleReference } from './reference-validator.js';

export const DEFAULT_BIBLE_EDITION = 'nwt';

export const TNM_EDITIONS = {
  nwt: {
    id: 'nwt',
    pubCode: 'nwt',
    name: 'Traducción del Nuevo Mundo (rev. 2019)',
    shortName: 'TNM (rev. 2019)',
    indexUrl: 'https://www.jw.org/es/biblioteca/biblia/nwt/libros/',
    description: 'Texto principal en español publicado oficialmente en jw.org.'
  },
  nwtsty: {
    id: 'nwtsty',
    pubCode: 'nwtsty',
    name: 'Traducción del Nuevo Mundo (Edición de estudio)',
    shortName: 'TNM · Edición de estudio',
    indexUrl: 'https://www.jw.org/es/biblioteca/biblia/biblia-estudio/libros/',
    description: 'Incluye notas de estudio, notas a pie de página, referencias marginales y material multimedia en jw.org.'
  }
};

export function getEditionMeta(editionId = DEFAULT_BIBLE_EDITION) {
  return TNM_EDITIONS[editionId] || TNM_EDITIONS[DEFAULT_BIBLE_EDITION];
}

/**
 * Construye la URL oficial de jw.org/finder para un libro, capítulo y versículo o rango.
 */
export function buildJwOrgReferenceUrl({
  bookId,
  chapter,
  verseStart = null,
  verseEnd = null,
  edition = DEFAULT_BIBLE_EDITION
} = {}) {
  const ed = getEditionMeta(edition);
  const book = getBookById(bookId);
  if (!book || !chapter) {
    return ed.indexUrl;
  }

  const chNum = Math.min(Math.max(parseInt(chapter, 10) || 1, 1), book.chapters);
  const b = String(book.id).padStart(2, '0');
  const c = String(chNum).padStart(3, '0');

  const maxV = getVerseCount(book.id, chNum);
  if (verseStart && Number.isInteger(Number(verseStart)) && Number(verseStart) >= 1) {
    const v1 = Math.min(Number(verseStart), maxV || Number(verseStart));
    const startCode = `${b}${c}${String(v1).padStart(3, '0')}`;

    if (verseEnd && Number.isInteger(Number(verseEnd)) && Number(verseEnd) > v1) {
      const v2 = Math.min(Number(verseEnd), maxV || Number(verseEnd));
      const endCode = `${b}${c}${String(v2).padStart(3, '0')}`;
      return `https://www.jw.org/finder?wtlocale=S&prefer=lang&bible=${startCode}-${endCode}&pub=${ed.pubCode}`;
    }

    return `https://www.jw.org/finder?wtlocale=S&prefer=lang&bible=${startCode}&pub=${ed.pubCode}`;
  }

  // Sin versículo específico: abrir el capítulo desde el versículo 1
  return `https://www.jw.org/finder?wtlocale=S&prefer=lang&bible=${b}${c}001&pub=${ed.pubCode}`;
}

/**
 * Valida un rango de versículos introducido manualmente para el capítulo activo (ej. "16", "4-7").
 */
export function parseChapterVerseRange(verseInput, bookId, chapter) {
  const raw = String(verseInput || '').trim();
  const book = getBookById(bookId);
  if (!book) return { valid: false, verseStart: null, verseEnd: null, reason: 'Libro no válido.' };
  if (!raw) return { valid: true, verseStart: null, verseEnd: null, reason: null };

  const match = raw.match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
  if (!match) {
    return {
      valid: false,
      verseStart: null,
      verseEnd: null,
      reason: 'Usa un número o rango válido (ej. 3 o 4-7).'
    };
  }

  const verseStart = parseInt(match[1], 10);
  const verseEnd = match[2] ? parseInt(match[2], 10) : null;
  const check = validateBibleReference({ book, chapter, verseStart, verseEnd });

  if (!check.valid) {
    return { valid: false, verseStart: null, verseEnd: null, reason: check.reason };
  }

  return {
    valid: true,
    verseStart,
    verseEnd,
    canonicalRef: formatCanonicalReference(book, chapter, verseStart, verseEnd),
    reason: null
  };
}
