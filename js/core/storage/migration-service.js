/**
 * Servicio de migración segura, transaccional e idempotente (TeoNotas 2.0 — Fase 8).
 *
 * Lee los datos previos de localStorage (v1, v2, v3, colecciones, historial y ajustes),
 * los normaliza hacia el esquema relacional de 8 tablas en IndexedDB / SQLite, verifica
 * integridad y conteos antes de completar y conserva el almacenamiento previo intacto
 * como red de seguridad ante fallos.
 */

import { DEFAULT_CATEGORY_SUGGESTIONS } from '../collections-repository.js';
import { normalizeNoteRecord } from '../notes-repository.js';
import { DB_VERSION } from './database-schema.js';

export const LEGACY_KEYS = Object.freeze({
  NOTES: ['teonotas_app_data_v3', 'teonotas_app_data_v2', 'teonotas_app_data_v1', 'teonotas_notes_v1', 'teonotas_notes'],
  COLLECTIONS: 'teonotas_v2_collections',
  BIBLE_HISTORY: 'teonotas_v2_bible_history',
  UI_PREFS: 'teonotas_v2_ui_prefs',
  USER_NAME: 'teonotas_user_name_v1',
  MIGRATION_META: 'teonotas_v2_migration_v1_meta'
});

function safeParseJson(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export class MigrationService {
  constructor({ storageEngine, localStorageRef = typeof localStorage !== 'undefined' ? localStorage : null, eventBus = null }) {
    this.engine = storageEngine;
    this.localStorage = localStorageRef;
    this.eventBus = eventBus;
  }

  readLegacySource() {
    const ls = this.localStorage;
    if (!ls) {
      return { notes: [], folders: [], categories: [], bibleHistory: [], settings: [] };
    }

    // 1. Notas desde la primera clave legada disponible (sin mezclar duplicados entre claves)
    let rawNotes = [];
    for (const key of LEGACY_KEYS.NOTES) {
      const parsed = safeParseJson(ls.getItem(key), null);
      if (Array.isArray(parsed) && parsed.length > 0) {
        rawNotes = parsed;
        break;
      }
      if (Array.isArray(parsed) && key === 'teonotas_app_data_v3') {
        rawNotes = [];
      }
    }
    const notesMap = new Map();
    rawNotes.forEach((raw) => {
      const norm = normalizeNoteRecord(raw);
      notesMap.set(norm.id, norm);
    });
    const notes = Array.from(notesMap.values());

    // 2. Carpetas y categorías
    const colsRaw = safeParseJson(ls.getItem(LEGACY_KEYS.COLLECTIONS), null);
    const nowIso = new Date().toISOString();
    const foldersMap = new Map();
    (Array.isArray(colsRaw?.folders) ? colsRaw.folders : []).forEach((f) => {
      if (f?.id && f?.name) {
        foldersMap.set(f.id, {
          id: f.id,
          name: String(f.name).trim(),
          color: f.color || '#263B57',
          createdAt: f.createdAt || nowIso,
          updatedAt: f.updatedAt || f.createdAt || nowIso
        });
      }
    });

    const categoriesMap = new Map();
    const rawCats = Array.isArray(colsRaw?.categories)
      ? colsRaw.categories
      : DEFAULT_CATEGORY_SUGGESTIONS.map((c) => ({ ...c, createdAt: nowIso, updatedAt: nowIso }));
    rawCats.forEach((c) => {
      if (c?.id && c?.name) {
        categoriesMap.set(c.id, {
          id: c.id,
          name: String(c.name).trim(),
          color: c.color || '#263B57',
          createdAt: c.createdAt || nowIso,
          updatedAt: c.updatedAt || c.createdAt || nowIso
        });
      }
    });

    // 3. Historial bíblico
    const historyRaw = safeParseJson(ls.getItem(LEGACY_KEYS.BIBLE_HISTORY), []);
    const historyMap = new Map();
    (Array.isArray(historyRaw) ? historyRaw : []).forEach((h) => {
      if (h?.id && h?.canonicalRef) {
        historyMap.set(h.id, h);
      }
    });

    // 4. Ajustes locales (app_settings)
    const settings = [];
    const uiPrefs = safeParseJson(ls.getItem(LEGACY_KEYS.UI_PREFS), null);
    if (uiPrefs && typeof uiPrefs === 'object') {
      settings.push({ key: 'ui_prefs', value: uiPrefs, updatedAt: nowIso });
    }
    const userName = ls.getItem(LEGACY_KEYS.USER_NAME);
    if (userName && userName.trim()) {
      settings.push({ key: 'user_name', value: userName.trim(), updatedAt: nowIso });
    }

    return {
      notes,
      folders: Array.from(foldersMap.values()),
      categories: Array.from(categoriesMap.values()),
      bibleHistory: Array.from(historyMap.values()),
      settings
    };
  }

  /**
   * Ejecuta la migración transaccional e idempotente si corresponde.
   * No borra localStorage; ante cualquier error revierte el destino y conserva los datos originales.
   */
  async migrateIfNeeded() {
    if (!this.engine?.driver) {
      return {
        status: 'skipped-fallback',
        migrated: false,
        counts: null,
        error: null
      };
    }

    await this.engine.loadFromDriver();
    const existingMigrations = this.engine.cachedSnapshot.schema_migrations || [];
    const alreadyMigrated = existingMigrations.some((m) => Number(m.version) >= DB_VERSION);

    if (alreadyMigrated) {
      return {
        status: 'already-migrated',
        migrated: false,
        counts: {
          notes: this.engine.cachedSnapshot.notes.length,
          folders: this.engine.cachedSnapshot.folders.length,
          categories: this.engine.cachedSnapshot.categories.length,
          bibleHistory: this.engine.cachedSnapshot.bible_history.length
        },
        error: null
      };
    }

    const legacy = this.readLegacySource();
    this.eventBus?.emit('storage:migration', { state: 'migrating', message: 'Migrando datos locales...' });

    try {
      // Combinar idempotentemente cualquier registro existente en destino con los registros legados (sin duplicar por ID)
      const mergedNotesMap = new Map();
      legacy.notes.forEach((n) => mergedNotesMap.set(n.id, n));
      (this.engine.cachedSnapshot.notes || []).forEach((n) => mergedNotesMap.set(n.id, n));

      const mergedFoldersMap = new Map();
      legacy.folders.forEach((f) => mergedFoldersMap.set(f.id, f));
      (this.engine.cachedSnapshot.folders || []).forEach((f) => mergedFoldersMap.set(f.id, f));

      const mergedCatsMap = new Map();
      legacy.categories.forEach((c) => mergedCatsMap.set(c.id, c));
      (this.engine.cachedSnapshot.categories || []).forEach((c) => mergedCatsMap.set(c.id, c));

      const mergedHistoryMap = new Map();
      legacy.bibleHistory.forEach((h) => mergedHistoryMap.set(h.id, h));
      (this.engine.cachedSnapshot.bible_history || []).forEach((h) => mergedHistoryMap.set(h.id, h));

      const mergedSettingsMap = new Map();
      legacy.settings.forEach((s) => mergedSettingsMap.set(s.key, s));
      (this.engine.cachedSnapshot.app_settings || []).forEach((s) => mergedSettingsMap.set(s.key, s));

      const nowIso = new Date().toISOString();
      const targetSnapshot = this.engine.buildRelationalTables({
        notes: Array.from(mergedNotesMap.values()),
        folders: Array.from(mergedFoldersMap.values()),
        categories: Array.from(mergedCatsMap.values()),
        bibleHistory: Array.from(mergedHistoryMap.values()),
        appSettings: Array.from(mergedSettingsMap.values()),
        schemaMigrations: [
          {
            version: DB_VERSION,
            name: 'initial_relational_schema_and_legacy_import',
            appliedAt: nowIso
          }
        ]
      });

      // Escritura atómica en transacción
      await this.engine.driver.writeAllRelationalSnapshot(targetSnapshot, { replaceExisting: false });

      // Verificación posterior leyendo desde el motor destino antes de confirmar éxito
      const verified = await this.engine.loadFromDriver();
      const verifiedNoteIds = new Set((verified?.notes || []).map((n) => n.id));
      for (const expectedNote of legacy.notes) {
        if (!verifiedNoteIds.has(expectedNote.id)) {
          throw new Error(`Verificación incompleta: falta la nota ${expectedNote.id} tras migrar.`);
        }
      }

      if (verified.folders.length < legacy.folders.length || verified.categories.length < legacy.categories.length) {
        throw new Error('Verificación incompleta en colecciones tras la migración.');
      }

      const counts = {
        notes: verified.notes.length,
        folders: verified.folders.length,
        categories: verified.categories.length,
        tags: verified.tags.length,
        bibleHistory: verified.bible_history.length,
        settings: verified.app_settings.length
      };

      // Registrar metadatos de respaldo sin borrar las claves originales de localStorage
      if (this.localStorage) {
        try {
          this.localStorage.setItem(
            LEGACY_KEYS.MIGRATION_META,
            JSON.stringify({
              version: DB_VERSION,
              engine: this.engine.getEngineLabel(),
              migratedAt: nowIso,
              legacyPreserved: true,
              counts
            })
          );
        } catch {
          // No fatal
        }
      }

      this.eventBus?.emit('storage:migration', {
        state: 'completed',
        message: 'Almacenamiento local listo.',
        counts
      });

      const hadLegacyUserData =
        legacy.notes.length > 0 ||
        legacy.folders.length > 0 ||
        legacy.bibleHistory.length > 0 ||
        legacy.settings.length > 0;

      return { status: 'completed', migrated: hadLegacyUserData, counts, error: null };
    } catch (err) {
      // Restaurar caché desde localStorage legado para que el usuario no pierda acceso ni datos
      this.engine.cachedSnapshot = this.engine.buildRelationalTables({
        notes: legacy.notes,
        folders: legacy.folders,
        categories: legacy.categories,
        bibleHistory: legacy.bibleHistory,
        appSettings: legacy.settings,
        schemaMigrations: []
      });

      const msg = err?.message || 'Error durante la migración de almacenamiento.';
      this.eventBus?.emit('storage:migration', {
        state: 'error',
        message: 'No se pudo completar la actualización del almacenamiento. Tus datos originales siguen a salvo.',
        detail: msg
      });

      return { status: 'error', migrated: false, counts: null, error: msg };
    }
  }
}
