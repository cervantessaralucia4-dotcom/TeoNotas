/**
 * Historial local de consultas bíblicas (sin almacenar textos bíblicos completos).
 */

import { getEditionMeta } from './tnm-service.js';

export const BIBLE_HISTORY_KEY = 'teonotas_v2_bible_history';
const MAX_HISTORY_ITEMS = 30;

export class BibleHistoryRepository {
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

  list() {
    if (this.engine) {
      const items = Array.isArray(this.engine.cachedSnapshot?.bible_history)
        ? this.engine.cachedSnapshot.bible_history
        : [];
      return [...items].sort((a, b) => new Date(b.consultedAt) - new Date(a.consultedAt));
    }

    if (!this.storage) return [];
    try {
      const raw = this.storage.getItem(BIBLE_HISTORY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  writeAll(entries) {
    const trimmed = entries.slice(0, MAX_HISTORY_ITEMS);
    if (this.engine) {
      this.engine.commitChanges({ bible_history: trimmed });
      return true;
    }
    if (!this.storage) return false;
    try {
      this.storage.setItem(BIBLE_HISTORY_KEY, JSON.stringify(trimmed));
      return true;
    } catch {
      return false;
    }
  }

  record({ canonicalRef, bookId, chapter, verseStart = null, verseEnd = null, verseLabel = 'Capítulo completo', edition = 'nwt' }) {
    if (!canonicalRef || !bookId || !chapter) return null;
    const edMeta = getEditionMeta(edition);

    const entry = {
      id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      canonicalRef,
      bookId: Number(bookId),
      chapter: Number(chapter),
      verseStart: verseStart ? Number(verseStart) : null,
      verseEnd: verseEnd ? Number(verseEnd) : null,
      verseLabel: verseLabel || 'Capítulo completo',
      edition: edMeta.id,
      editionLabel: edMeta.shortName,
      consultedAt: new Date().toISOString()
    };

    const current = this.list().filter(
      (item) => !(item.canonicalRef === entry.canonicalRef && item.edition === entry.edition)
    );
    current.unshift(entry);
    this.writeAll(current);
    this.eventBus?.emit('bible:history-changed', { action: 'record', entry });
    return entry;
  }

  remove(id) {
    const filtered = this.list().filter((item) => item.id !== id);
    this.writeAll(filtered);
    this.eventBus?.emit('bible:history-changed', { action: 'remove', id });
    return filtered;
  }

  clear() {
    this.writeAll([]);
    this.eventBus?.emit('bible:history-changed', { action: 'clear' });
    return [];
  }
}
