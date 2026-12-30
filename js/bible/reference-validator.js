/**
 * Validador canónico de referencias bíblicas contra el catálogo de 66 libros y VERSE_COUNTS.
 */

import { getVerseCount } from './bible-catalog.js';

/**
 * Valida libro, capítulo, versículo inicial/final y límites reales de cada capítulo.
 */
export function validateBibleReference({ book, chapter, verseStart = null, verseEnd = null, verses = [] }) {
  if (!book || typeof book.id !== 'number') {
    return { valid: false, reason: 'El libro bíblico no existe en el catálogo.', maxChapters: 0, maxVerses: 0 };
  }

  const ch = Number(chapter);
  if (!Number.isInteger(ch) || ch < 1) {
    return { valid: false, reason: 'El número de capítulo debe ser positivo.', maxChapters: book.chapters, maxVerses: 0 };
  }

  if (ch > book.chapters) {
    return {
      valid: false,
      reason: `${book.name} tiene ${book.chapters} capítulo(s); el capítulo ${ch} no existe.`,
      maxChapters: book.chapters,
      maxVerses: 0
    };
  }

  const maxVerses = getVerseCount(book.id, ch);

  if (verseStart !== null && verseStart !== undefined) {
    const vStart = Number(verseStart);
    if (!Number.isInteger(vStart) || vStart < 1) {
      return { valid: false, reason: 'El versículo debe ser mayor o igual a 1.', maxChapters: book.chapters, maxVerses };
    }
    if (maxVerses > 0 && vStart > maxVerses) {
      return {
        valid: false,
        reason: `${book.name} ${ch} solo tiene ${maxVerses} versículo(s).`,
        maxChapters: book.chapters,
        maxVerses
      };
    }

    if (verseEnd !== null && verseEnd !== undefined) {
      const vEnd = Number(verseEnd);
      if (!Number.isInteger(vEnd) || vEnd < 1) {
        return { valid: false, reason: 'El versículo final del rango no es válido.', maxChapters: book.chapters, maxVerses };
      }
      if (vStart > vEnd) {
        return {
          valid: false,
          reason: `El versículo inicial (${vStart}) no puede ser mayor que el final (${vEnd}).`,
          maxChapters: book.chapters,
          maxVerses
        };
      }
      if (maxVerses > 0 && vEnd > maxVerses) {
        return {
          valid: false,
          reason: `${book.name} ${ch} solo tiene ${maxVerses} versículo(s).`,
          maxChapters: book.chapters,
          maxVerses
        };
      }
    }
  }

  if (Array.isArray(verses) && verses.length > 0) {
    for (const v of verses) {
      if (!Number.isInteger(v) || v < 1 || (maxVerses > 0 && v > maxVerses)) {
        return {
          valid: false,
          reason: `${book.name} ${ch}:${v} excede los límites del capítulo (${maxVerses} versículos).`,
          maxChapters: book.chapters,
          maxVerses
        };
      }
    }
  }

  return { valid: true, reason: null, maxChapters: book.chapters, maxVerses };
}
