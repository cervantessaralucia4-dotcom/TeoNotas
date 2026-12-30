/**
 * Motor estructurado de análisis y reconocimiento automático de referencias bíblicas.
 * Separa: normalización, identificación de libro, análisis de capítulo/versículos y validación.
 */

import { BIBLE_BOOKS } from './bible-catalog.js';
import { formatCanonicalReference, normalizeBookToken, stripAccents } from './reference-normalizer.js';
import { validateBibleReference } from './reference-validator.js';

const WORD_CHAR_RE = /[a-z0-9áéíóúüñ]/i;

const FOLLOWING_UNIT_WORDS = new Set([
  'anos', 'dias', 'meses', 'semanas', 'horas', 'minutos', 'segundos',
  'veces', 'personas', 'hermanos', 'capitulos', 'versiculos', 'paginas', 'puntos'
]);

/**
 * Construye índice único de alias normalizados -> libro, ordenado por longitud descendente
 * para priorizar libros compuestos ("1 corintios" antes que "corintios", "1 juan" antes que "juan").
 */
function buildBookAliasEntries() {
  const map = new Map();

  for (const book of BIBLE_BOOKS) {
    const candidates = new Set([
      book.name,
      book.normalizedName,
      book.abbrev,
      ...(book.aliases || [])
    ]);

    for (const cand of candidates) {
      const norm = normalizeBookToken(cand);
      if (!norm) continue;
      if (!map.has(norm)) {
        map.set(norm, book);
      }
    }
  }

  return Array.from(map.entries())
    .sort((a, b) => b[0].length - a[0].length)
    .map(([alias, book]) => ({ alias, book }));
}

const BOOK_ALIAS_ENTRIES = buildBookAliasEntries();
const ALIAS_LOOKUP = new Map(BOOK_ALIAS_ENTRIES.map((e) => [e.alias, e.book]));

/**
 * Construye expresiones ligeras por segmento para detectar encabezados de libro
 * incluyendo ordinales opcionales ("1", "2", "3", "I", "II", "III") y puntos ("Mt.").
 */
function matchBookAt(normalizedText, startIndex) {
  if (startIndex > 0 && WORD_CHAR_RE.test(normalizedText[startIndex - 1])) {
    return null;
  }

  // Tomar una ventana corta desde startIndex para evaluar prefijos de libro
  const slice = normalizedText.slice(startIndex, startIndex + 36);
  const headMatch = slice.match(
    /^(?:(?:iii|ii|i|[123])\s*\.?\s*)?(?:el\s+cantar\s+de\s+los\s+cantares|cantar\s+de\s+los\s+cantares|[a-z]+\.?)(?:\s+[a-z]+\.?)?/i
  );
  if (!headMatch) return null;

  // Probar del prefijo más largo al más corto (ej. "1 corintios" antes de "1")
  const tokens = headMatch[0].trim().split(/\s+/);
  for (let len = tokens.length; len >= 1; len -= 1) {
    const rawCandidate = tokens.slice(0, len).join(' ');
    const normCandidate = normalizeBookToken(rawCandidate);
    const book = ALIAS_LOOKUP.get(normCandidate);
    if (!book) continue;

    // Verificar longitud exacta en el texto original (respetando posiciones)
    const regexStr = rawCandidate
      .split(/\s+/)
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('\\s+');
    const exactMatch = slice.match(new RegExp(`^(${regexStr}\\.?)`, 'i'));
    if (!exactMatch) continue;

    const endPos = startIndex + exactMatch[1].length;
    const nextChar = normalizedText[endPos] || '';
    // Evitar confundir libro dentro de otra palabra (ej. "juanita", "rutina", "amor")
    if (nextChar && /[a-z]/i.test(nextChar)) {
      continue;
    }

    return { book, rawBook: exactMatch[1], endPos };
  }

  return null;
}

/**
 * Interpreta capítulo y versículos inmediatamente después de un libro identificado.
 */
function parseChapterAndVersesAfter(text, afterBookPos) {
  const rest = text.slice(afterBookPos);

  // Caso 1: libro:cap:vers(-vers) -> ej. "mateo:5:3", "Mt:5:3-5"
  let m = rest.match(/^\s*:\s*(-?\d+)\s*:\s*(-?\d+)(?:\s*[-–]\s*(-?\d+))?/);
  if (m) {
    const rawConsumed = m[0];
    const chapter = parseInt(m[1], 10);
    const verseStart = parseInt(m[2], 10);
    const verseEnd = m[3] !== undefined ? parseInt(m[3], 10) : null;
    if (/[a-z]/i.test(rest[rawConsumed.length] || '')) return null;
    return {
      chapter,
      verseStart,
      verseEnd,
      verses: buildVerseRangeList(verseStart, verseEnd),
      consumedLength: rawConsumed.length
    };
  }

  // Caso 2: "Mateo 5, versículo 3" / "Mateo capítulo 5 versículo 3-5"
  m = rest.match(
    /^\s+(?:cap[ií]tulo|cap\.?)?\s*(-?\d+)\s*(?:,\s*|\s+)vers[ií]culos?\s+(-?\d+)(?:\s*[-–]\s*(-?\d+))?/i
  );
  if (m) {
    const rawConsumed = m[0];
    const chapter = parseInt(m[1], 10);
    const verseStart = parseInt(m[2], 10);
    const verseEnd = m[3] !== undefined ? parseInt(m[3], 10) : null;
    if (/[a-z]/i.test(rest[rawConsumed.length] || '')) return null;
    return {
      chapter,
      verseStart,
      verseEnd,
      verses: buildVerseRangeList(verseStart, verseEnd),
      consumedLength: rawConsumed.length
    };
  }

  // Caso 3: "Juan capítulo 3" / "Mateo cap. 5"
  m = rest.match(/^\s+(?:cap[ií]tulo|cap\.?)\s+(-?\d+)\b/i);
  if (m) {
    const rawConsumed = m[0];
    const chapter = parseInt(m[1], 10);
    if (/[a-z]/i.test(rest[rawConsumed.length] || '')) return null;
    return {
      chapter,
      verseStart: null,
      verseEnd: null,
      verses: [],
      consumedLength: rawConsumed.length
    };
  }

  // Caso 4: "Mateo 5:3", "1 Corintios 13:4-7", "Mateo 28:19, 20"
  m = rest.match(/^\s*(-?\d+)\s*:\s*(-?\d+)(?:\s*[-–]\s*(-?\d+))?((?:\s*,\s*\d+(?:\s*[-–]\s*\d+)?)*)/);
  if (m) {
    const rawConsumed = m[0];
    const chapter = parseInt(m[1], 10);
    const verseStart = parseInt(m[2], 10);
    const verseEnd = m[3] !== undefined ? parseInt(m[3], 10) : null;
    const extraTail = m[4] || '';

    // Evitar consumir si inmediatamente siguen letras pegadas (ej. "5:3a") o guión de rango incompleto ("5:3-")
    const afterMatch = rest.slice(rawConsumed.length);
    if (/[a-z]/i.test(afterMatch[0] || '') || /^\s*[-–]/.test(afterMatch)) return null;

    const verses = buildVerseRangeList(verseStart, verseEnd);
    let extraVerses = null;
    if (extraTail && !verseEnd) {
      extraVerses = [verseStart];
      for (const part of extraTail.split(',').slice(1)) {
        const rangeMatch = part.trim().match(/^(\d+)\s*[-–]\s*(\d+)$/);
        if (rangeMatch) {
          const s = parseInt(rangeMatch[1], 10);
          const e = parseInt(rangeMatch[2], 10);
          for (let v = s; v <= e && v - s <= 200; v += 1) {
            verses.push(v);
            extraVerses.push(v);
          }
        } else {
          const single = parseInt(part.trim(), 10);
          if (!Number.isNaN(single)) {
            verses.push(single);
            extraVerses.push(single);
          }
        }
      }
    }

    return {
      chapter,
      verseStart,
      verseEnd,
      extraVerses,
      verses,
      consumedLength: rawConsumed.length
    };
  }

  // Rechazar formato incompleto como "Mateo 5:" sin versículo
  if (/^\s*-?\d+\s*:/.test(rest)) {
    return null;
  }

  // Caso 5: Solo capítulo ("Salmos 23", "Salmo 23", "Mateo 5")
  m = rest.match(/^\s+(-?\d+)(?=$|[\s.,;!?)\]"'»])/);
  if (m) {
    const rawConsumed = m[0];
    const chapter = parseInt(m[1], 10);
    const afterNum = rest.slice(rawConsumed.length);

    // No aceptar decimales, dos puntos siguientes ni rangos incompletos
    if (/^\.\d/.test(afterNum) || /^\s*[-–:]/.test(afterNum)) return null;

    // Evitar falsos positivos si el número va seguido de unidades comunes
    const nextWordMatch = afterNum.match(/^\s+([a-záéíóúüñ]+)/i);
    if (nextWordMatch) {
      const nextWord = stripAccents(nextWordMatch[1]).toLowerCase();
      if (FOLLOWING_UNIT_WORDS.has(nextWord)) {
        return null;
      }
    }

    return {
      chapter,
      verseStart: null,
      verseEnd: null,
      verses: [],
      consumedLength: rawConsumed.length
    };
  }

  return null;
}

function buildVerseRangeList(start, end) {
  if (!Number.isInteger(start) || start < 1) return [];
  if (end === null || end === undefined) return [start];
  if (!Number.isInteger(end) || end < start || end - start > 200) return [];
  const list = [];
  for (let v = start; v <= end; v += 1) {
    list.push(v);
  }
  return list;
}

function formatVerseLabel(parsed) {
  if (Array.isArray(parsed.extraVerses) && parsed.extraVerses.length > 0 && !parsed.verseEnd) {
    return parsed.extraVerses.join(', ');
  }
  if (parsed.verseStart && parsed.verseEnd && parsed.verseEnd !== parsed.verseStart) {
    return `${parsed.verseStart}-${parsed.verseEnd}`;
  }
  if (parsed.verseStart) {
    return String(parsed.verseStart);
  }
  return 'Capítulo completo';
}

/**
 * Analiza un texto libre y devuelve todas las referencias bíblicas encontradas.
 */
export function findBibleReferences(text, { includeInvalid = false } = {}) {
  if (!text || typeof text !== 'string') return [];

  const normText = stripAccents(text).toLowerCase();
  const results = [];
  let cursor = 0;

  while (cursor < text.length) {
    // Saltar caracteres que no pueden iniciar un libro
    if (!/[a-z1-3]/i.test(normText[cursor])) {
      cursor += 1;
      continue;
    }

    const bookMatch = matchBookAt(normText, cursor);
    if (!bookMatch) {
      // Avanzar hasta el final del token alfanumérico actual para rendimiento O(n)
      while (cursor < text.length && WORD_CHAR_RE.test(normText[cursor])) {
        cursor += 1;
      }
      continue;
    }

    const parsed = parseChapterAndVersesAfter(text, bookMatch.endPos);
    if (!parsed) {
      cursor = bookMatch.endPos;
      continue;
    }

    const start = cursor;
    const end = bookMatch.endPos + parsed.consumedLength;
    const rawText = text.slice(start, end);
    const validation = validateBibleReference({
      book: bookMatch.book,
      chapter: parsed.chapter,
      verseStart: parsed.verseStart,
      verseEnd: parsed.verseEnd,
      verses: parsed.verses
    });

    if (validation.valid || includeInvalid) {
      results.push({
        start,
        end,
        rawText,
        canonicalRef: formatCanonicalReference(
          bookMatch.book,
          parsed.chapter,
          parsed.verseStart,
          parsed.verseEnd,
          parsed.extraVerses
        ),
        book: bookMatch.book,
        chapter: parsed.chapter,
        verseStart: parsed.verseStart,
        verseEnd: parsed.verseEnd,
        verses: parsed.verses,
        verseLabel: formatVerseLabel(parsed),
        valid: validation.valid,
        invalidReason: validation.reason
      });
    }

    cursor = end;
  }

  return results;
}

/**
 * Evalúa un texto corto que representa una referencia única (ej. campo Texto bíblico principal).
 */
export function parseSingleReference(text) {
  const clean = String(text || '').trim();
  if (!clean) return null;
  const all = findBibleReferences(clean, { includeInvalid: true });
  return all[0] || null;
}

/**
 * Extrae las referencias canónicas únicas válidas encontradas en uno o varios textos.
 */
export function extractUniqueCanonicalRefs(...texts) {
  const refs = new Set();
  for (const t of texts) {
    if (!t) continue;
    for (const match of findBibleReferences(String(t))) {
      refs.add(match.canonicalRef);
    }
  }
  return Array.from(refs);
}
