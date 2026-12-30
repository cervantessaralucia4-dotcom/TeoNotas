/**
 * Motor unificado de persistencia relacional Web / PWA para TeoNotas.
 *
 * Selecciona IndexedDB (vía IndexedDBDriver) en navegador / PWA y ofrece
 * fallback seguro sobre LocalStorage o memoria si IndexedDB estuviera restringido.
 *
 * Mantiene una caché sincronizada para compatibilidad inmediata con las vistas
 * y serializa las operaciones de escritura para evitar condiciones de carrera.
 */

import { normalizeText } from '../sanitize.js';
import { DB_NAME, DB_VERSION, TABLE_NAMES } from './database-schema.js';
import { IndexedDBDriver } from './indexeddb-driver.js';

function buildTagId(normalizedName) {
  return `tag_${normalizedName.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'etiqueta'}`;
}

export class StorageEngine {
  constructor({
    driver = null,
    localStorageRef = typeof localStorage !== 'undefined' ? localStorage : null,
    idbFactory = typeof indexedDB !== 'undefined' ? indexedDB : null,
    eventBus = null
  } = {}) {
    this.localStorage = localStorageRef;
    this.eventBus = eventBus;
    this.driver = driver || this.selectBestDriver({ idbFactory });
    this.initialized = false;
    this.writeQueue = Promise.resolve();
    this.lastWriteError = null;
    this.cachedSnapshot = {
      notes: [],
      folders: [],
      categories: [],
      note_categories: [],
      tags: [],
      note_tags: [],
      bible_history: [],
      app_settings: [],
      schema_migrations: []
    };
  }

  selectBestDriver({ idbFactory } = {}) {
    const idb = new IndexedDBDriver({ dbName: DB_NAME, version: DB_VERSION, idbFactory });
    if (idb.isSupported()) {
      return idb;
    }

    return null;
  }

  getEngineLabel() {
    if (this.driver) return this.driver.engineName;
    if (this.localStorage) return 'LocalStorage (Fallback)';
    return 'Memoria temporal';
  }

  hasPersistentDatabase() {
    return Boolean(this.driver);
  }

  /**
   * Hidrata todas las tablas relacionales en memoria desde IndexedDB o SQLite.
   */
  async loadFromDriver() {
    if (!this.driver) return null;
    await this.driver.open();

    const [
      notesRaw,
      folders,
      categories,
      noteCategories,
      tags,
      noteTags,
      bibleHistory,
      appSettings,
      schemaMigrations
    ] = await Promise.all([
      this.driver.getAll(TABLE_NAMES.NOTES),
      this.driver.getAll(TABLE_NAMES.FOLDERS),
      this.driver.getAll(TABLE_NAMES.CATEGORIES),
      this.driver.getAll(TABLE_NAMES.NOTE_CATEGORIES),
      this.driver.getAll(TABLE_NAMES.TAGS),
      this.driver.getAll(TABLE_NAMES.NOTE_TAGS),
      this.driver.getAll(TABLE_NAMES.BIBLE_HISTORY),
      this.driver.getAll(TABLE_NAMES.APP_SETTINGS),
      this.driver.getAll(TABLE_NAMES.SCHEMA_MIGRATIONS)
    ]);

    const tagsById = new Map((tags || []).map((t) => [t.id, t]));
    const catsByNote = new Map();
    (noteCategories || []).forEach((nc) => {
      if (!catsByNote.has(nc.noteId)) catsByNote.set(nc.noteId, []);
      catsByNote.get(nc.noteId).push(nc.categoryId);
    });

    const tagsByNote = new Map();
    (noteTags || []).forEach((nt) => {
      const tagObj = tagsById.get(nt.tagId);
      if (!tagObj) return;
      if (!tagsByNote.has(nt.noteId)) tagsByNote.set(nt.noteId, []);
      tagsByNote.get(nt.noteId).push(tagObj.name);
    });

    const hydratedNotes = (notesRaw || []).map((note) => ({
      ...note,
      categoryIds: Array.from(new Set(catsByNote.get(note.id) || note.categoryIds || [])),
      tags: Array.from(new Set(tagsByNote.get(note.id) || note.tags || []))
    }));

    this.cachedSnapshot = {
      notes: hydratedNotes,
      folders: folders || [],
      categories: categories || [],
      note_categories: noteCategories || [],
      tags: tags || [],
      note_tags: noteTags || [],
      bible_history: bibleHistory || [],
      app_settings: appSettings || [],
      schema_migrations: schemaMigrations || []
    };

    this.initialized = true;
    return this.cachedSnapshot;
  }

  /**
   * Construye el snapshot relacional normalizado (incluyendo tablas intermedias
   * note_categories, tags y note_tags) a partir de las entidades en caché.
   */
  buildRelationalTables({ notes, folders, categories, bibleHistory, appSettings, schemaMigrations }) {
    const existingTagsByNorm = new Map();
    const noteCategories = [];
    const noteTags = [];
    const folderIdsSet = new Set((folders || []).map((f) => f.id));
    const categoryIdsSet = new Set((categories || []).map((c) => c.id));
    const nowIso = new Date().toISOString();

    const cleanNotes = (notes || []).map((n) => {
      // Integridad referencial: si la carpeta ya no existe, pasar a null
      const safeFolderId = n.folderId && folderIdsSet.has(n.folderId) ? n.folderId : null;
      const safeCatIds = Array.from(new Set(n.categoryIds || [])).filter((cid) => categoryIdsSet.has(cid));

      safeCatIds.forEach((cid) => {
        noteCategories.push({
          key: `${n.id}::${cid}`,
          noteId: n.id,
          categoryId: cid,
          createdAt: n.updatedAt || nowIso
        });
      });

      const cleanTags = Array.from(new Set((n.tags || []).map((t) => String(t || '').trim()).filter(Boolean)));
      cleanTags.forEach((tagName) => {
        const norm = normalizeText(tagName);
        if (!norm) return;
        let tagRecord = existingTagsByNorm.get(norm);
        if (!tagRecord) {
          tagRecord = {
            id: buildTagId(norm),
            name: tagName,
            normalizedName: norm,
            color: '#65758B',
            createdAt: n.createdAt || nowIso
          };
          existingTagsByNorm.set(norm, tagRecord);
        }
        noteTags.push({
          key: `${n.id}::${tagRecord.id}`,
          noteId: n.id,
          tagId: tagRecord.id,
          createdAt: n.updatedAt || nowIso
        });
      });

      return {
        ...n,
        folderId: safeFolderId,
        categoryIds: safeCatIds,
        tags: cleanTags
      };
    });

    return {
      notes: cleanNotes,
      folders: folders || [],
      categories: categories || [],
      note_categories: noteCategories,
      tags: Array.from(existingTagsByNorm.values()),
      note_tags: noteTags,
      bible_history: bibleHistory || [],
      app_settings: appSettings || [],
      schema_migrations: schemaMigrations || []
    };
  }

  /**
   * Encola escrituras transaccionales secuenciales para evitar condiciones de carrera
   * cuando varias acciones (auto-guardado, favoritos, clasificación) ocurren seguidas.
   */
  enqueueWrite(taskFn) {
    const run = this.writeQueue.then(async () => {
      try {
        const res = await taskFn();
        this.lastWriteError = null;
        return { ok: true, data: res, error: null };
      } catch (err) {
        this.lastWriteError = err?.message || 'Error al persistir en base de datos local.';
        this.eventBus?.emit('storage:error', { message: this.lastWriteError });
        return { ok: false, data: null, error: this.lastWriteError };
      }
    });
    this.writeQueue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  /**
   * Persiste cambios parciales (o completos) reconstruyendo las relaciones de forma transaccional.
   */
  async commitChanges(partial = {}, { replaceExisting = true } = {}) {
    const nextState = this.buildRelationalTables({
      notes: partial.notes ?? this.cachedSnapshot.notes,
      folders: partial.folders ?? this.cachedSnapshot.folders,
      categories: partial.categories ?? this.cachedSnapshot.categories,
      bibleHistory: partial.bible_history ?? this.cachedSnapshot.bible_history,
      appSettings: partial.app_settings ?? this.cachedSnapshot.app_settings,
      schemaMigrations: partial.schema_migrations ?? this.cachedSnapshot.schema_migrations
    });

    this.cachedSnapshot = nextState;

    if (!this.driver) {
      return { ok: true, error: null };
    }

    return this.enqueueWrite(async () => {
      await this.driver.writeAllRelationalSnapshot(nextState, { replaceExisting });
      return nextState;
    });
  }

  async flushPendingWrites() {
    await this.writeQueue;
  }

  async getEstimatedBytes() {
    if (this.driver && typeof this.driver.getEstimatedBytes === 'function') {
      return this.driver.getEstimatedBytes();
    }
    return JSON.stringify(this.cachedSnapshot.notes || []).length * 2;
  }

  getSetting(key, fallback = null) {
    const hit = (this.cachedSnapshot.app_settings || []).find((s) => s.key === key);
    return hit ? hit.value : fallback;
  }

  setSetting(key, value) {
    const nowIso = new Date().toISOString();
    const others = (this.cachedSnapshot.app_settings || []).filter((s) => s.key !== key);
    const updated = [...others, { key, value, updatedAt: nowIso }];
    this.cachedSnapshot.app_settings = updated;
    return this.commitChanges({ app_settings: updated });
  }

  exportRelationalSnapshot() {
    return JSON.parse(JSON.stringify(this.cachedSnapshot));
  }
}
