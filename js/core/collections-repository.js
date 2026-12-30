/**
 * Repositorio centralizado de Carpetas y Categorías para "Mi biblioteca" (TeoNotas 2.0).
 * Preparado para futura migración a SQLite sin duplicar notas.
 */

import { normalizeText } from './sanitize.js';

export const COLLECTIONS_STORAGE_KEY = 'teonotas_v2_collections';

export const COLLECTION_COLORS = [
  '#263B57',
  '#C49A62',
  '#2E7D5B',
  '#6D28D9',
  '#0F766E',
  '#B83B4B',
  '#65758B'
];

export const DEFAULT_CATEGORY_SUGGESTIONS = [
  { id: 'cat_estudios_biblicos', name: 'Estudios bíblicos', color: '#263B57' },
  { id: 'cat_reuniones', name: 'Reuniones', color: '#0F766E' },
  { id: 'cat_discursos', name: 'Discursos', color: '#C49A62' },
  { id: 'cat_reflexiones', name: 'Reflexiones personales', color: '#6D28D9' },
  { id: 'cat_lectura', name: 'Lectura bíblica', color: '#2E7D5B' },
  { id: 'cat_congregacion', name: 'Congregación', color: '#65758B' },
  { id: 'cat_asambleas', name: 'Asambleas', color: '#B83B4B' }
];

export const SQLITE_COLLECTIONS_SCHEMA = `
CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#263B57',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#263B57',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

export function sanitizeCollectionColor(color, fallback = COLLECTION_COLORS[0]) {
  const raw = String(color || '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(raw) ? raw : fallback;
}

function generateCollectionId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export class CollectionsRepository {
  constructor(storageOrEngine = typeof localStorage !== 'undefined' ? localStorage : null, eventBus = null) {
    if (storageOrEngine && typeof storageOrEngine.commitChanges === 'function') {
      this.engine = storageOrEngine;
      this.storage = storageOrEngine.localStorage || null;
    } else {
      this.engine = null;
      this.storage = storageOrEngine;
    }
    this.eventBus = eventBus;
  }

  readState() {
    const nowIso = new Date().toISOString();
    const buildInitial = () => ({
      initialized: true,
      folders: [],
      categories: DEFAULT_CATEGORY_SUGGESTIONS.map((c) => ({
        ...c,
        createdAt: nowIso,
        updatedAt: nowIso
      }))
    });

    if (this.engine) {
      const snap = this.engine.cachedSnapshot || {};
      const folders = Array.isArray(snap.folders) ? snap.folders : [];
      let categories = Array.isArray(snap.categories) ? snap.categories : [];
      const seededFlag = this.engine.getSetting('collections_seeded_v1', false);

      if (categories.length === 0 && !seededFlag) {
        categories = buildInitial().categories;
        this.engine.cachedSnapshot.categories = categories;
        this.engine.setSetting('collections_seeded_v1', true);
        this.engine.commitChanges({ folders, categories });
      }

      return {
        ok: true,
        data: { initialized: true, folders, categories },
        error: null
      };
    }

    if (!this.storage) {
      return { ok: false, data: buildInitial(), error: 'Almacenamiento no disponible.' };
    }

    try {
      const raw = this.storage.getItem(COLLECTIONS_STORAGE_KEY);
      if (!raw) {
        const seeded = buildInitial();
        this.storage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify(seeded));
        return { ok: true, data: seeded, error: null };
      }
      const parsed = JSON.parse(raw);
      return {
        ok: true,
        data: {
          initialized: true,
          folders: Array.isArray(parsed.folders) ? parsed.folders : [],
          categories: Array.isArray(parsed.categories) ? parsed.categories : []
        },
        error: null
      };
    } catch (err) {
      return {
        ok: false,
        data: { initialized: true, folders: [], categories: [] },
        error: `No se pudieron leer las colecciones (${err?.message || 'error'}).`
      };
    }
  }

  writeState(state) {
    if (this.engine) {
      this.engine.commitChanges({
        folders: state.folders || [],
        categories: state.categories || []
      });
      return { ok: true, error: null };
    }

    if (!this.storage) {
      return { ok: false, error: 'Almacenamiento local no disponible.' };
    }
    try {
      this.storage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify(state));
      return { ok: true, error: null };
    } catch (err) {
      return { ok: false, error: `No se pudieron guardar las colecciones (${err?.message || 'error'}).` };
    }
  }

  /* ------------------------------------------------------------------------
     Carpetas
     ------------------------------------------------------------------------ */
  listFolders() {
    return this.readState().data.folders;
  }

  getFolderById(id) {
    if (!id) return null;
    return this.listFolders().find((f) => f.id === id) || null;
  }

  createFolder({ name, color = COLLECTION_COLORS[0] } = {}) {
    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return { ok: false, data: null, error: 'El nombre de la carpeta no puede estar vacío.' };
    }

    const res = this.readState();
    const state = res.data;
    const norm = normalizeText(cleanName);
    if (state.folders.some((f) => normalizeText(f.name) === norm)) {
      return { ok: false, data: null, error: `Ya existe una carpeta llamada «${cleanName}».` };
    }

    const nowIso = new Date().toISOString();
    const folder = {
      id: generateCollectionId('folder'),
      name: cleanName,
      color: sanitizeCollectionColor(color, COLLECTION_COLORS[0]),
      createdAt: nowIso,
      updatedAt: nowIso
    };

    state.folders.push(folder);
    const writeRes = this.writeState(state);
    if (!writeRes.ok) return { ok: false, data: null, error: writeRes.error };

    this.eventBus?.emit('collections:changed', { type: 'folder:create', folder });
    return { ok: true, data: folder, error: null };
  }

  renameFolder(id, newName, color = null) {
    const cleanName = String(newName || '').trim();
    if (!cleanName) {
      return { ok: false, data: null, error: 'El nombre de la carpeta no puede estar vacío.' };
    }

    const res = this.readState();
    const state = res.data;
    const idx = state.folders.findIndex((f) => f.id === id);
    if (idx < 0) {
      return { ok: false, data: null, error: 'Carpeta no encontrada.' };
    }

    const norm = normalizeText(cleanName);
    if (state.folders.some((f) => f.id !== id && normalizeText(f.name) === norm)) {
      return { ok: false, data: null, error: `Ya existe otra carpeta llamada «${cleanName}».` };
    }

    state.folders[idx] = {
      ...state.folders[idx],
      name: cleanName,
      color: color ? sanitizeCollectionColor(color, state.folders[idx].color) : state.folders[idx].color,
      updatedAt: new Date().toISOString()
    };

    const writeRes = this.writeState(state);
    if (!writeRes.ok) return { ok: false, data: null, error: writeRes.error };

    this.eventBus?.emit('collections:changed', { type: 'folder:update', folder: state.folders[idx] });
    return { ok: true, data: state.folders[idx], error: null };
  }

  /**
   * Elimina la carpeta y conserva todas sus notas asignándolas a "Sin carpeta" (folderId = null).
   */
  deleteFolder(id, notesRepo = null) {
    const res = this.readState();
    const state = res.data;
    const exists = state.folders.some((f) => f.id === id);
    if (!exists) {
      return { ok: false, reassignedCount: 0, error: 'Carpeta no encontrada.' };
    }

    let reassignedCount = 0;
    if (notesRepo && typeof notesRepo.unassignFolder === 'function') {
      reassignedCount = notesRepo.unassignFolder(id);
    }

    state.folders = state.folders.filter((f) => f.id !== id);
    const writeRes = this.writeState(state);
    if (!writeRes.ok) return { ok: false, reassignedCount, error: writeRes.error };

    this.eventBus?.emit('collections:changed', { type: 'folder:delete', id, reassignedCount });
    return { ok: true, reassignedCount, error: null };
  }

  /* ------------------------------------------------------------------------
     Categorías
     ------------------------------------------------------------------------ */
  listCategories() {
    return this.readState().data.categories;
  }

  getCategoryById(id) {
    if (!id) return null;
    return this.listCategories().find((c) => c.id === id) || null;
  }

  createCategory({ name, color = COLLECTION_COLORS[0] } = {}) {
    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return { ok: false, data: null, error: 'El nombre de la categoría no puede estar vacío.' };
    }

    const res = this.readState();
    const state = res.data;
    const norm = normalizeText(cleanName);
    if (state.categories.some((c) => normalizeText(c.name) === norm)) {
      return { ok: false, data: null, error: `Ya existe la categoría «${cleanName}».` };
    }

    const nowIso = new Date().toISOString();
    const category = {
      id: generateCollectionId('cat'),
      name: cleanName,
      color: sanitizeCollectionColor(color, COLLECTION_COLORS[0]),
      createdAt: nowIso,
      updatedAt: nowIso
    };

    state.categories.push(category);
    const writeRes = this.writeState(state);
    if (!writeRes.ok) return { ok: false, data: null, error: writeRes.error };

    this.eventBus?.emit('collections:changed', { type: 'category:create', category });
    return { ok: true, data: category, error: null };
  }

  updateCategory(id, { name, color } = {}) {
    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return { ok: false, data: null, error: 'El nombre de la categoría no puede estar vacío.' };
    }

    const res = this.readState();
    const state = res.data;
    const idx = state.categories.findIndex((c) => c.id === id);
    if (idx < 0) {
      return { ok: false, data: null, error: 'Categoría no encontrada.' };
    }

    const norm = normalizeText(cleanName);
    if (state.categories.some((c) => c.id !== id && normalizeText(c.name) === norm)) {
      return { ok: false, data: null, error: `Ya existe otra categoría llamada «${cleanName}».` };
    }

    state.categories[idx] = {
      ...state.categories[idx],
      name: cleanName,
      color: color ? sanitizeCollectionColor(color, state.categories[idx].color) : state.categories[idx].color,
      updatedAt: new Date().toISOString()
    };

    const writeRes = this.writeState(state);
    if (!writeRes.ok) return { ok: false, data: null, error: writeRes.error };

    this.eventBus?.emit('collections:changed', { type: 'category:update', category: state.categories[idx] });
    return { ok: true, data: state.categories[idx], error: null };
  }

  deleteCategory(id, notesRepo = null) {
    const res = this.readState();
    const state = res.data;
    if (!state.categories.some((c) => c.id === id)) {
      return { ok: false, error: 'Categoría no encontrada.' };
    }

    if (notesRepo && typeof notesRepo.detachCategory === 'function') {
      notesRepo.detachCategory(id);
    }

    state.categories = state.categories.filter((c) => c.id !== id);
    const writeRes = this.writeState(state);
    if (!writeRes.ok) return { ok: false, error: writeRes.error };

    this.eventBus?.emit('collections:changed', { type: 'category:delete', id });
    return { ok: true, error: null };
  }
}
