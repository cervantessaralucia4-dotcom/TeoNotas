/**
 * Capa de repositorio y persistencia local única para las notas de TeoNotas 2.0.
 * Compatible con la clave original `teonotas_app_data_v3` sin duplicar almacenamientos.
 */

import { parseSingleReference } from '../bible/reference-parser.js';
import { generateNoteId, getLocalDateInputValue, normalizeText, sanitizeRichHtml, stripHtml } from './sanitize.js';
import { getMeetingTypeMeta } from './meeting-types.js';

export const NOTES_STORAGE_KEY = 'teonotas_app_data_v3';

/**
 * Esquema SQLite preparado para futura integración Android con @capacitor-community/sqlite.
 */
export const SQLITE_NOTES_SCHEMA = `
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  meeting_type TEXT NOT NULL DEFAULT 'fin_semana',
  speaker TEXT NOT NULL DEFAULT '',
  meeting_date TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  main_bible_ref TEXT NOT NULL DEFAULT '',
  main_bible_text TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  personal_application TEXT NOT NULL DEFAULT '',
  references_json TEXT NOT NULL DEFAULT '[]',
  folder_id TEXT DEFAULT NULL,
  category_ids_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  is_favorite INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notes_updated_at ON notes(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_notes_favorite ON notes(is_favorite);
CREATE INDEX IF NOT EXISTS idx_notes_folder_id ON notes(folder_id);
`;

export function noteToSQLiteRow(note) {
  const n = normalizeNoteRecord(note);
  return {
    id: n.id,
    title: n.title,
    meeting_type: n.meetingType,
    speaker: n.speaker,
    meeting_date: n.meetingDate,
    location: n.location,
    main_bible_ref: n.mainBibleText.ref,
    main_bible_text: n.mainBibleText.text,
    content: n.content,
    summary: n.summary,
    personal_application: n.personalApplication,
    references_json: JSON.stringify(n.references || []),
    folder_id: n.folderId || null,
    category_ids_json: JSON.stringify(n.categoryIds || []),
    tags_json: JSON.stringify(n.tags || []),
    is_favorite: n.isFavorite ? 1 : 0,
    created_at: n.createdAt,
    updated_at: n.updatedAt
  };
}

export function sqliteRowToNote(row = {}) {
  const parseJsonArray = (val) => {
    try {
      const parsed = JSON.parse(val || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  return normalizeNoteRecord({
    id: row.id,
    title: row.title,
    meetingType: row.meeting_type,
    speaker: row.speaker,
    meetingDate: row.meeting_date,
    location: row.location,
    mainBibleText: {
      ref: row.main_bible_ref || '',
      text: row.main_bible_text || ''
    },
    content: row.content,
    summary: row.summary,
    personalApplication: row.personal_application,
    references: parseJsonArray(row.references_json),
    folderId: row.folder_id || null,
    categoryIds: parseJsonArray(row.category_ids_json),
    tags: parseJsonArray(row.tags_json),
    isFavorite: Boolean(row.is_favorite),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

/**
 * Normaliza un registro de nota (incluyendo notas legadas de v1) al modelo v2.
 */
export function normalizeNoteRecord(raw = {}) {
  const nowIso = new Date().toISOString();
  const mainRef =
    typeof raw.mainBibleText === 'string'
      ? raw.mainBibleText
      : (raw.mainBibleText?.ref ?? raw.keyScripture?.ref ?? '');
  const mainText =
    typeof raw.mainBibleText === 'object' && raw.mainBibleText !== null
      ? (raw.mainBibleText.text ?? '')
      : (raw.keyScripture?.text ?? '');

  const rawDate = raw.meetingDate ?? raw.date ?? getLocalDateInputValue();
  const normalizedDate = String(rawDate).includes('T') ? String(rawDate).slice(0, 10) : String(rawDate);

  const refsSource = Array.isArray(raw.references)
    ? raw.references
    : (Array.isArray(raw.scriptures) ? raw.scriptures : []);

  const references = Array.from(
    new Set(
      refsSource
        .map((r) => String(r || '').trim())
        .filter(Boolean)
    )
  );

  if (mainRef && !references.includes(mainRef.trim())) {
    references.unshift(mainRef.trim());
  }

  return {
    id: raw.id || generateNoteId(),
    title: typeof raw.title === 'string' ? raw.title : '',
    meetingType: raw.meetingType || raw.type || 'fin_semana',
    speaker: typeof raw.speaker === 'string' ? raw.speaker : '',
    meetingDate: normalizedDate,
    location: typeof raw.location === 'string' ? raw.location : '',
    mainBibleText: {
      ref: String(mainRef || '').trim(),
      text: String(mainText || '').trim()
    },
    content: sanitizeRichHtml(typeof raw.content === 'string' ? raw.content : ''),
    summary: typeof raw.summary === 'string' ? raw.summary : '',
    personalApplication: typeof raw.personalApplication === 'string'
      ? raw.personalApplication
      : (typeof raw.application === 'string' ? raw.application : ''),
    references,
    folderId: typeof raw.folderId === 'string' && raw.folderId.trim() ? raw.folderId.trim() : null,
    categoryIds: Array.isArray(raw.categoryIds)
      ? Array.from(new Set(raw.categoryIds.map((c) => String(c || '').trim()).filter(Boolean)))
      : [],
    tags: Array.isArray(raw.tags)
      ? Array.from(new Set(raw.tags.map((t) => String(t || '').trim()).filter(Boolean)))
      : [],
    isFavorite: Boolean(raw.isFavorite ?? raw.pinned ?? false),
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || raw.createdAt || nowIso
  };
}

/**
 * Adaptador por defecto sobre Web LocalStorage (intercambiable por IndexedDB u otro).
 */
export class LocalStorageAdapter {
  constructor(storageKey = NOTES_STORAGE_KEY, storageRef = typeof localStorage !== 'undefined' ? localStorage : null) {
    this.storageKey = storageKey;
    this.storage = storageRef;
  }

  isAvailable() {
    if (!this.storage) return false;
    try {
      const probe = '__teonotas_probe__';
      this.storage.setItem(probe, '1');
      this.storage.removeItem(probe);
      return true;
    } catch {
      return false;
    }
  }

  readAll() {
    if (!this.storage) {
      return { ok: false, data: [], error: 'El almacenamiento local no está disponible en este navegador.' };
    }
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return { ok: true, data: [], error: null };
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return { ok: false, data: [], error: 'El formato de notas almacenado no es válido.' };
      }
      return { ok: true, data: parsed.map(normalizeNoteRecord), error: null };
    } catch (err) {
      return {
        ok: false,
        data: [],
        error: `No se pudieron leer las notas locales (${err?.message || 'error de lectura'}).`
      };
    }
  }

  writeAll(notes) {
    if (!this.storage) {
      return { ok: false, error: 'El almacenamiento local no está disponible en este entorno.' };
    }
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(notes));
      return { ok: true, error: null };
    } catch (err) {
      const isQuota = err && (err.name === 'QuotaExceededError' || err.code === 22);
      return {
        ok: false,
        error: isQuota
          ? 'Memoria local llena. Libera espacio o exporta un respaldo antes de guardar más notas.'
          : `Error al guardar en almacenamiento local (${err?.message || 'error desconocido'}).`
      };
    }
  }

  getEstimatedSizeBytes() {
    if (!this.storage) return 0;
    try {
      const raw = this.storage.getItem(this.storageKey) || '';
      return raw.length * 2;
    } catch {
      return 0;
    }
  }
}

/**
 * Adaptador relacional conectado a StorageEngine (IndexedDB en Web / SQLite en Capacitor Android).
 */
export class RelationalNotesAdapter {
  constructor(storageEngine) {
    this.engine = storageEngine;
    this.lastAsyncPromise = Promise.resolve({ ok: true });
  }

  isAvailable() {
    return Boolean(this.engine);
  }

  getEngineName() {
    return this.engine?.getEngineLabel() || 'Almacenamiento local';
  }

  readAll() {
    if (!this.engine) {
      return { ok: false, data: [], error: 'Motor de base de datos no inicializado.' };
    }
    const rows = Array.isArray(this.engine.cachedSnapshot?.notes) ? this.engine.cachedSnapshot.notes : [];
    // Evita re-ejecutar normalizeNoteRecord / sanitizeRichHtml en lecturas repetidas;
    // la normalización garantizada ocurre en writeAll() y al cargar desde el driver.
    const prepared = rows.map((row) => (
      row && typeof row.mainBibleText === 'object' && Array.isArray(row.references)
        ? row
        : normalizeNoteRecord(row)
    ));
    return {
      ok: !this.engine.lastWriteError,
      data: prepared,
      error: this.engine.lastWriteError || null
    };
  }

  writeAll(notes) {
    if (!this.engine) {
      return { ok: false, error: 'Motor de base de datos no inicializado.' };
    }
    const normalized = Array.isArray(notes) ? notes.map(normalizeNoteRecord) : [];
    // Actualiza caché inmediata y encola transacción ACID en IndexedDB/SQLite
    this.lastAsyncPromise = this.engine.commitChanges({ notes: normalized });
    return { ok: true, error: null, pendingPromise: this.lastAsyncPromise };
  }

  async flushWrites() {
    await this.engine?.flushPendingWrites();
    return this.lastAsyncPromise;
  }

  getEstimatedSizeBytes() {
    const notes = this.engine?.cachedSnapshot?.notes || [];
    try {
      return JSON.stringify(notes).length * 2;
    } catch {
      return 0;
    }
  }
}

/**
 * Repositorio de notas desacoplado de la UI.
 */
export class NotesRepository {
  constructor(adapter = new LocalStorageAdapter(), eventBus = null) {
    this.adapter = adapter;
    this.eventBus = eventBus;
    this.searchIndexCache = new Map();
  }

  getStorageStatus() {
    const available = this.adapter.isAvailable();
    const bytes = this.adapter.getEstimatedSizeBytes();
    const kb = Math.round((bytes / 1024) * 10) / 10;
    const engineName = typeof this.adapter.getEngineName === 'function'
      ? this.adapter.getEngineName()
      : 'LocalStorage';
    return {
      available,
      bytes,
      engineName,
      label: available ? `${engineName} · ${kb} KB` : 'Almacenamiento restringido'
    };
  }

  async flushPendingWrites() {
    if (typeof this.adapter.flushWrites === 'function') {
      return this.adapter.flushWrites();
    }
    return { ok: true };
  }

  listNotes() {
    const res = this.adapter.readAll();
    const sorted = [...res.data].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    return { ...res, data: sorted };
  }

  getById(id) {
    if (!id) return null;
    const { data } = this.listNotes();
    return data.find((n) => n.id === id) || null;
  }

  createEmptyNote(meetingType = 'fin_semana') {
    const nowIso = new Date().toISOString();
    const note = normalizeNoteRecord({
      id: generateNoteId(),
      title: '',
      meetingType,
      speaker: '',
      meetingDate: getLocalDateInputValue(),
      location: '',
      mainBibleText: { ref: '', text: '' },
      content: '',
      summary: '',
      personalApplication: '',
      references: [],
      isFavorite: false,
      createdAt: nowIso,
      updatedAt: nowIso
    });
    return this.saveNote(note);
  }

  saveNote(noteInput) {
    const readRes = this.adapter.readAll();
    if (!readRes.ok && !this.adapter.isAvailable()) {
      return { ok: false, data: null, error: readRes.error };
    }

    const notes = readRes.data;
    const existingIdx = notes.findIndex((n) => n.id === noteInput?.id);
    const existing = existingIdx >= 0 ? notes[existingIdx] : null;

    // Protección ante sobrescrituras concurrentes: si el registro guardado se modificó por otro flujo
    // (p. ej. favorito o clasificación en biblioteca) después de cargar el borrador, preservar esos campos.
    const mergedInput = existing && noteInput?._loadedUpdatedAt && existing.updatedAt !== noteInput._loadedUpdatedAt
      ? {
          ...noteInput,
          isFavorite: existing.isFavorite,
          folderId: existing.folderId,
          categoryIds: existing.categoryIds,
          tags: existing.tags
        }
      : { ...noteInput };
    delete mergedInput._loadedUpdatedAt;

    const normalized = normalizeNoteRecord({
      ...mergedInput,
      updatedAt: new Date().toISOString()
    });

    // Sincronizar referencias detectables básicas desde Texto Base y contenido
    const refs = new Set(normalized.references);
    if (normalized.mainBibleText.ref) {
      refs.add(normalized.mainBibleText.ref);
    }
    normalized.references = Array.from(refs);

    if (existingIdx >= 0) {
      notes[existingIdx] = normalized;
    } else {
      notes.unshift(normalized);
    }

    const writeRes = this.adapter.writeAll(notes);
    if (!writeRes.ok) {
      return { ok: false, data: null, error: writeRes.error };
    }

    if (writeRes.pendingPromise) {
      writeRes.pendingPromise.then((asyncRes) => {
        if (asyncRes && !asyncRes.ok) {
          this.eventBus?.emit('notes:save-error', { noteId: normalized.id, error: asyncRes.error });
        }
      });
    }

    this.searchIndexCache.delete(normalized.id);
    this.eventBus?.emit('notes:changed', { action: 'save', note: normalized });
    return { ok: true, data: normalized, error: null };
  }

  toggleFavorite(id) {
    const readRes = this.adapter.readAll();
    if (!readRes.ok) return { ok: false, data: null, error: readRes.error };

    const notes = readRes.data;
    const idx = notes.findIndex((n) => n.id === id);
    if (idx < 0) {
      return { ok: false, data: null, error: 'No se encontró la nota solicitada.' };
    }

    notes[idx] = {
      ...notes[idx],
      isFavorite: !notes[idx].isFavorite,
      updatedAt: new Date().toISOString()
    };

    const writeRes = this.adapter.writeAll(notes);
    if (!writeRes.ok) {
      return { ok: false, data: null, error: writeRes.error };
    }

    this.eventBus?.emit('notes:changed', { action: 'favorite', note: notes[idx] });
    return { ok: true, data: notes[idx], error: null };
  }

  duplicateNote(id) {
    const original = this.getById(id);
    if (!original) {
      return { ok: false, data: null, error: 'No se encontró la nota original para duplicar.' };
    }

    const baseTitle = original.title?.trim() || 'Nota sin título';
    const copyTitle = baseTitle.endsWith('(Copia)') ? `${baseTitle} 2` : `${baseTitle} (Copia)`;
    const nowIso = new Date().toISOString();

    const copyNote = normalizeNoteRecord({
      ...original,
      id: generateNoteId(),
      title: copyTitle,
      mainBibleText: { ...(original.mainBibleText || { ref: '', text: '' }) },
      references: [...(original.references || [])],
      folderId: original.folderId || null,
      categoryIds: [...(original.categoryIds || [])],
      tags: [...(original.tags || [])],
      isFavorite: false,
      createdAt: nowIso,
      updatedAt: nowIso
    });

    const readRes = this.adapter.readAll();
    if (!readRes.ok && !this.adapter.isAvailable()) {
      return { ok: false, data: null, error: readRes.error };
    }

    const notes = readRes.data;
    notes.unshift(copyNote);
    const writeRes = this.adapter.writeAll(notes);
    if (!writeRes.ok) {
      return { ok: false, data: null, error: writeRes.error };
    }

    this.eventBus?.emit('notes:changed', { action: 'duplicate', note: copyNote });
    return { ok: true, data: copyNote, error: null };
  }

  moveNoteToFolder(id, folderId = null) {
    const readRes = this.adapter.readAll();
    if (!readRes.ok) return { ok: false, data: null, error: readRes.error };

    const notes = readRes.data;
    const idx = notes.findIndex((n) => n.id === id);
    if (idx < 0) return { ok: false, data: null, error: 'Nota no encontrada.' };

    notes[idx] = {
      ...notes[idx],
      folderId: folderId || null,
      updatedAt: new Date().toISOString()
    };

    const writeRes = this.adapter.writeAll(notes);
    if (!writeRes.ok) return { ok: false, data: null, error: writeRes.error };

    this.eventBus?.emit('notes:changed', { action: 'move-folder', note: notes[idx] });
    return { ok: true, data: notes[idx], error: null };
  }

  updateNoteClassification(id, { folderId, categoryIds, tags } = {}) {
    const readRes = this.adapter.readAll();
    if (!readRes.ok) return { ok: false, data: null, error: readRes.error };

    const notes = readRes.data;
    const idx = notes.findIndex((n) => n.id === id);
    if (idx < 0) return { ok: false, data: null, error: 'Nota no encontrada.' };

    notes[idx] = normalizeNoteRecord({
      ...notes[idx],
      folderId: folderId !== undefined ? (folderId || null) : notes[idx].folderId,
      categoryIds: Array.isArray(categoryIds) ? categoryIds : notes[idx].categoryIds,
      tags: Array.isArray(tags) ? tags : notes[idx].tags,
      updatedAt: new Date().toISOString()
    });

    const writeRes = this.adapter.writeAll(notes);
    if (!writeRes.ok) return { ok: false, data: null, error: writeRes.error };

    this.eventBus?.emit('notes:changed', { action: 'classify', note: notes[idx] });
    return { ok: true, data: notes[idx], error: null };
  }

  unassignFolder(folderId) {
    const readRes = this.adapter.readAll();
    if (!readRes.ok) return 0;

    let count = 0;
    const updated = readRes.data.map((n) => {
      if (n.folderId === folderId) {
        count += 1;
        return { ...n, folderId: null };
      }
      return n;
    });

    if (count > 0) {
      this.adapter.writeAll(updated);
      this.eventBus?.emit('notes:changed', { action: 'unassign-folder', folderId });
    }
    return count;
  }

  detachCategory(categoryId) {
    const readRes = this.adapter.readAll();
    if (!readRes.ok) return 0;

    let count = 0;
    const updated = readRes.data.map((n) => {
      if ((n.categoryIds || []).includes(categoryId)) {
        count += 1;
        return { ...n, categoryIds: n.categoryIds.filter((c) => c !== categoryId) };
      }
      return n;
    });

    if (count > 0) {
      this.adapter.writeAll(updated);
      this.eventBus?.emit('notes:changed', { action: 'detach-category', categoryId });
    }
    return count;
  }

  deleteNote(id) {
    const readRes = this.adapter.readAll();
    if (!readRes.ok) return { ok: false, error: readRes.error };

    const filtered = readRes.data.filter((n) => n.id !== id);
    const writeRes = this.adapter.writeAll(filtered);
    if (!writeRes.ok) return { ok: false, error: writeRes.error };

    this.searchIndexCache.delete(id);
    this.eventBus?.emit('notes:changed', { action: 'delete', id });
    return { ok: true, error: null };
  }

  getStats(preloadedNotes = null) {
    const notes = Array.isArray(preloadedNotes) ? preloadedNotes : this.listNotes().data;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const notesThisMonth = notes.filter((n) => {
      const refDate = new Date(n.createdAt || n.meetingDate);
      return !Number.isNaN(refDate.getTime()) &&
        refDate.getFullYear() === currentYear &&
        refDate.getMonth() === currentMonth;
    }).length;

    const favoriteNotes = notes.filter((n) => n.isFavorite).length;
    const lastModifiedNote = notes[0] || null;

    return {
      totalNotes: notes.length,
      notesThisMonth,
      favoriteNotes,
      lastModifiedNote
    };
  }

  getSearchableBlob(note) {
    const cached = this.searchIndexCache.get(note.id);
    if (cached && cached.updatedAt === note.updatedAt) {
      return cached;
    }

    const typeMeta = getMeetingTypeMeta(note.meetingType);
    const plainContent = normalizeText(stripHtml(note.content));
    const entry = {
      updatedAt: note.updatedAt,
      title: normalizeText(note.title),
      plainContent,
      summary: normalizeText(note.summary),
      app: normalizeText(note.personalApplication),
      speaker: normalizeText(note.speaker),
      mainRef: normalizeText(note.mainBibleText?.ref),
      mainText: normalizeText(note.mainBibleText?.text),
      refsText: normalizeText((note.references || []).join(' ')),
      tagsText: normalizeText((note.tags || []).join(' ')),
      typeLabels: normalizeText(`${note.meetingType} ${typeMeta.label} ${typeMeta.shortLabel}`)
    };

    if (this.searchIndexCache.size > 600) {
      this.searchIndexCache.clear();
    }
    this.searchIndexCache.set(note.id, entry);
    return entry;
  }

  /**
   * Búsqueda avanzada local por título, contenido, resumen, aplicación personal,
   * predicador, texto bíblico principal, referencias, categorías y etiquetas.
   */
  searchNotes(query, notesSource = null, { collectionsRepo = null } = {}) {
    const notes = notesSource || this.listNotes().data;
    const clean = normalizeText(query);
    if (!clean) return notes;

    const parsedRef = parseSingleReference(query);
    const canonicalNeedle = parsedRef?.valid ? normalizeText(parsedRef.canonicalRef) : null;

    const categoryMap = new Map();
    if (collectionsRepo) {
      collectionsRepo.listCategories().forEach((c) => {
        categoryMap.set(c.id, normalizeText(c.name));
      });
    }

    return notes.filter((note) => {
      const idx = this.getSearchableBlob(note);
      const catsText = (note.categoryIds || []).map((id) => categoryMap.get(id) || '').join(' ');

      const directMatch =
        idx.title.includes(clean) ||
        idx.plainContent.includes(clean) ||
        idx.summary.includes(clean) ||
        idx.app.includes(clean) ||
        idx.speaker.includes(clean) ||
        idx.mainRef.includes(clean) ||
        idx.mainText.includes(clean) ||
        idx.refsText.includes(clean) ||
        idx.tagsText.includes(clean) ||
        catsText.includes(clean) ||
        idx.typeLabels.includes(clean);

      if (directMatch) return true;
      if (canonicalNeedle && (idx.mainRef.includes(canonicalNeedle) || idx.refsText.includes(canonicalNeedle))) {
        return true;
      }
      return false;
    });
  }
}
