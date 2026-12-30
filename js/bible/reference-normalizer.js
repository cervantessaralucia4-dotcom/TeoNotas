/**
 * Normalización de nombres de libros bíblicos, separadores y formato canónico de citas.
 */

export function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Normaliza un fragmento candidato de nombre de libro bíblico en español.
 */
export function normalizeBookToken(raw) {
  let clean = stripAccents(raw)
    .toLowerCase()
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Convertir prefijos ordinales romanos o textuales al formato numérico estándar (1, 2, 3)
  clean = clean
    .replace(/^iii\s+/, '3 ')
    .replace(/^ii\s+/, '2 ')
    .replace(/^i\s+/, '1 ')
    .replace(/^([123])\s*[aª]\s+/, '$1 ')
    .replace(/^(primera|primer|1ra)\s+(de\s+)?/, '1 ')
    .replace(/^(segunda|segundo|2da)\s+(de\s+)?/, '2 ')
    .replace(/^(tercera|tercer|3ra)\s+(de\s+)?/, '3 ')
    .replace(/^([123])([a-z])/, '$1 $2');

  return clean.replace(/\s+/g, ' ').trim();
}

/**
 * Formatea una referencia canónica legible (ej. "Mateo 5:3", "Salmos 23", "1 Corintios 13:4-7").
 */
export function formatCanonicalReference(book, chapter, verseStart = null, verseEnd = null, extraVerses = null) {
  if (!book || !chapter) return '';
  if (Array.isArray(extraVerses) && extraVerses.length > 0 && !verseEnd) {
    if (extraVerses.length === 1) {
      return `${book.name} ${chapter}:${extraVerses[0]}`;
    }
    return `${book.name} ${chapter}:${extraVerses.join(', ')}`;
  }
  if (verseStart && verseEnd && verseEnd !== verseStart) {
    return `${book.name} ${chapter}:${verseStart}-${verseEnd}`;
  }
  if (verseStart) {
    return `${book.name} ${chapter}:${verseStart}`;
  }
  return `${book.name} ${chapter}`;
}
