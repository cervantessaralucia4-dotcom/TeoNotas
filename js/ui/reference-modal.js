/**
 * Panel emergente de consulta para referencias bíblicas reconocidas desde las notas (Fase 6).
 * Enlaza directamente a la Traducción del Nuevo Mundo oficial en jw.org (edición normal o estudio),
 * registra el historial y permite abrir Consultar Biblia regresando sin perder la posición.
 */

import { getVerseCount } from '../bible/bible-catalog.js';
import { buildJwOrgReferenceUrl, getEditionMeta } from '../bible/tnm-service.js';
import { PlatformBridge } from '../core/platform.js';

export class BibleReferenceModal {
  constructor({ modals, prefs, historyRepo, toast, onOpenInBible, onCloseRestoreEditor }) {
    this.modals = modals;
    this.prefs = prefs;
    this.historyRepo = historyRepo;
    this.toast = toast;
    this.onOpenInBible = onOpenInBible || (() => {});
    this.onCloseRestoreEditor = onCloseRestoreEditor || (() => {});
    this.currentRefData = null;
    this.isBound = false;
  }

  init() {
    if (this.isBound) return;
    this.isBound = true;

    document.getElementById('btn-bible-ref-open-jw')?.addEventListener('click', async () => {
      if (!this.currentRefData) return;
      const edition = this.prefs?.bibleEdition || 'nwt';
      const verseStart = this.currentRefData.verses?.[0] || null;
      const verseEnd = this.currentRefData.verses?.length > 1
        ? this.currentRefData.verses[this.currentRefData.verses.length - 1]
        : null;

      this.historyRepo?.record({
        canonicalRef: this.currentRefData.canonicalRef,
        bookId: this.currentRefData.book.id,
        chapter: this.currentRefData.chapter,
        verseStart,
        verseEnd,
        verseLabel: this.currentRefData.verseLabel,
        edition
      });

      if (!PlatformBridge.isOnline()) {
        this.toast?.show('Sin conexión a Internet. El reconocimiento funciona offline; conéctate para abrir jw.org.', 'accent');
        return;
      }

      const url = buildJwOrgReferenceUrl({
        bookId: this.currentRefData.book.id,
        chapter: this.currentRefData.chapter,
        verseStart,
        verseEnd,
        edition
      });
      await PlatformBridge.openExternalUrl(url);
    });

    document.getElementById('btn-bible-ref-open-reader')?.addEventListener('click', () => {
      if (!this.currentRefData) return;
      const target = { ...this.currentRefData };
      this.modals.close('modal-bible-ref');
      this.onOpenInBible(target);
    });

    document.querySelectorAll('[data-modal-close="modal-bible-ref"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setTimeout(() => this.onCloseRestoreEditor(), 30);
      });
    });
  }

  open(refData) {
    if (!refData || !refData.book) return;
    this.currentRefData = refData;

    const edition = this.prefs?.bibleEdition || 'nwt';
    const edMeta = getEditionMeta(edition);
    const verseStart = refData.verses?.[0] || null;
    const verseEnd = refData.verses?.length > 1 ? refData.verses[refData.verses.length - 1] : null;
    const jwUrl = buildJwOrgReferenceUrl({
      bookId: refData.book.id,
      chapter: refData.chapter,
      verseStart,
      verseEnd,
      edition
    });

    const fullRefEl = document.getElementById('modal-bible-ref-title');
    const bookEl = document.getElementById('bible-ref-book-name');
    const chapterEl = document.getElementById('bible-ref-chapter-num');
    const versesEl = document.getElementById('bible-ref-verses-label');
    const editionEl = document.getElementById('bible-ref-edition-name');
    const countEl = document.getElementById('bible-ref-chapter-info');
    const offlineEl = document.getElementById('bible-ref-offline-warning');
    const openJwBtn = document.getElementById('btn-bible-ref-open-jw');

    if (fullRefEl) fullRefEl.textContent = refData.canonicalRef;
    if (bookEl) bookEl.textContent = refData.book.name;
    if (chapterEl) chapterEl.textContent = String(refData.chapter);
    if (versesEl) versesEl.textContent = refData.verseLabel || 'Capítulo completo';
    if (editionEl) editionEl.textContent = edMeta.name;
    if (openJwBtn) openJwBtn.setAttribute('data-jw-url', jwUrl);

    if (countEl) {
      const totalVerses = getVerseCount(refData.book.id, refData.chapter);
      countEl.textContent = `${refData.book.name} ${refData.chapter} (${totalVerses} versículos) · Fuente oficial: jw.org. Tu nota permanece intacta al volver.`;
    }

    if (offlineEl) {
      offlineEl.classList.toggle('hidden', PlatformBridge.isOnline());
    }

    this.modals.open('modal-bible-ref');
  }
}
