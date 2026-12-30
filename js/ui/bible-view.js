/**
 * Controlador de la pantalla "Consultar Biblia" con la Traducción del Nuevo Mundo (jw.org).
 */

import { BIBLE_BOOKS, getBookById, getVerseCount } from '../bible/bible-catalog.js';
import { formatCanonicalReference } from '../bible/reference-normalizer.js';
import { parseSingleReference } from '../bible/reference-parser.js';
import { buildJwOrgReferenceUrl, getEditionMeta, parseChapterVerseRange } from '../bible/tnm-service.js';
import { PlatformBridge } from '../core/platform.js';
import { escapeHtml, formatRelativeDateTime } from '../core/sanitize.js';
import { ICONS } from './icons.js';

export class BibleViewController {
  constructor({ uiState, prefs, notesRepo, historyRepo, eventBus, toast, modals, onReturnToNote }) {
    this.uiState = uiState;
    this.prefs = prefs;
    this.notesRepo = notesRepo;
    this.historyRepo = historyRepo;
    this.eventBus = eventBus;
    this.toast = toast;
    this.modals = modals;
    this.onReturnToNote = onReturnToNote || (() => {});

    this.state = {
      edition: this.prefs?.bibleEdition || 'nwt',
      testament: 'ALL',
      bookFilter: '',
      selectedBook: BIBLE_BOOKS[0],
      selectedChapter: 1,
      verseStart: null,
      verseEnd: null,
      cameFromNote: false
    };

    this.isBound = false;
  }

  init() {
    if (this.isBound) return;
    this.isBound = true;

    this.bindReferenceSearch();
    this.bindBookAndChapterControls();
    this.bindEditionAndOpenControls();
    this.bindHistoryAndNotesRefs();
    this.bindConnectivityStatus();

    this.refsDirty = false;
    this.eventBus?.on('notes:changed', () => {
      const viewEl = typeof document !== 'undefined' ? document.getElementById('view-bible') : null;
      if (viewEl && !viewEl.classList.contains('is-active')) {
        this.refsDirty = true;
        return;
      }
      this.renderNoteReferences();
    });
    this.eventBus?.on('bible:history-changed', () => this.renderHistory());

    this.syncEditionUI();
    this.renderBooks();
    this.renderChapters();
    this.renderPassageView();
    this.renderNoteReferences();
    this.renderHistory();
    this.updateConnectivityBanner();
  }

  flushPendingRender() {
    if (this.refsDirty) {
      this.refsDirty = false;
      this.renderNoteReferences();
    }
  }

  bindReferenceSearch() {
    const form = document.getElementById('form-bible-ref-search');
    const refInput = document.getElementById('bible-ref-search-input');
    const clearBtn = document.getElementById('btn-bible-ref-clear');

    refInput?.addEventListener('input', () => {
      clearBtn?.classList.toggle('hidden', !refInput.value.trim());
    });

    clearBtn?.addEventListener('click', () => {
      if (refInput) refInput.value = '';
      clearBtn.classList.add('hidden');
      this.setSearchFeedback('', 'neutral');
      refInput?.focus();
    });

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleReferenceSearch(refInput?.value || '');
    });

    document.getElementById('btn-bible-focus-search')?.addEventListener('click', () => {
      refInput?.focus();
      refInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    document.getElementById('btn-bible-return-note')?.addEventListener('click', () => {
      this.state.cameFromNote = false;
      this.syncReturnNoteButton();
      this.onReturnToNote();
    });
  }

  handleReferenceSearch(rawQuery) {
    const query = String(rawQuery || '').trim();
    if (!query) {
      this.setSearchFeedback('Escribe una referencia bíblica (ej. Mateo 5:3, Juan 3:16, Salmos 23).', 'warning');
      return false;
    }

    const parsed = parseSingleReference(query);
    if (!parsed) {
      this.setSearchFeedback('No se reconoció una referencia válida. Prueba con "Mateo 5:3" o "Salmos 23".', 'warning');
      return false;
    }

    if (!parsed.valid) {
      this.setSearchFeedback(parsed.invalidReason || 'La referencia indicada está fuera de los límites bíblicos.', 'warning');
      return false;
    }

    this.setSearchFeedback(`Referencia validada: ${parsed.canonicalRef}`, 'success');
    this.loadReference({
      book: parsed.book,
      chapter: parsed.chapter,
      verseStart: parsed.verseStart,
      verseEnd: parsed.verseEnd,
      recordHistory: true
    });
    return true;
  }

  setSearchFeedback(message, tone = 'neutral') {
    const el = document.getElementById('bible-ref-search-feedback');
    if (!el) return;
    if (!message) {
      el.textContent = '';
      el.className = 'bible-search-feedback hidden';
      return;
    }
    el.textContent = message;
    el.className = `bible-search-feedback is-${tone}`;
  }

  bindBookAndChapterControls() {
    const bookSearchInput = document.getElementById('bible-book-search');
    const clearBookBtn = document.getElementById('btn-bible-search-clear');

    bookSearchInput?.addEventListener('input', (e) => {
      this.state.bookFilter = e.target.value.trim();
      clearBookBtn?.classList.toggle('hidden', !this.state.bookFilter);
      this.renderBooks();
    });

    clearBookBtn?.addEventListener('click', () => {
      if (bookSearchInput) bookSearchInput.value = '';
      this.state.bookFilter = '';
      clearBookBtn.classList.add('hidden');
      this.renderBooks();
    });

    document.querySelectorAll('[data-bible-testament]').forEach((tab) => {
      tab.addEventListener('click', () => {
        this.state.testament = tab.getAttribute('data-bible-testament');
        document.querySelectorAll('[data-bible-testament]').forEach((t) => {
          t.classList.toggle('is-active', t === tab);
        });
        this.renderBooks();
      });
    });

    document.getElementById('btn-bible-prev-book')?.addEventListener('click', () => this.stepBook(-1));
    document.getElementById('btn-bible-next-book')?.addEventListener('click', () => this.stepBook(1));
    document.getElementById('btn-bible-prev-chapter')?.addEventListener('click', () => this.stepChapter(-1));
    document.getElementById('btn-bible-next-chapter')?.addEventListener('click', () => this.stepChapter(1));

    const verseForm = document.getElementById('form-bible-verse-filter');
    const verseInput = document.getElementById('bible-verse-range-input');
    verseForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.applyVerseRange(verseInput?.value || '');
    });
    document.getElementById('btn-bible-verse-clear')?.addEventListener('click', () => {
      if (verseInput) verseInput.value = '';
      this.state.verseStart = null;
      this.state.verseEnd = null;
      this.renderPassageView();
    });
  }

  applyVerseRange(rawValue) {
    const check = parseChapterVerseRange(rawValue, this.state.selectedBook.id, this.state.selectedChapter);
    if (!check.valid) {
      this.toast.show(check.reason || 'Versículo fuera de rango', 'accent');
      return false;
    }
    this.state.verseStart = check.verseStart;
    this.state.verseEnd = check.verseEnd;
    this.renderPassageView();
    if (check.verseStart) {
      this.recordCurrentInHistory();
    }
    return true;
  }

  bindEditionAndOpenControls() {
    document.querySelectorAll('[data-bible-edition]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const edition = btn.getAttribute('data-bible-edition');
        this.setEdition(edition);
      });
    });

    document.getElementById('btn-bible-open-jw')?.addEventListener('click', () => {
      this.openCurrentPassageOnJwOrg(this.state.edition);
    });

    document.getElementById('btn-bible-open-study')?.addEventListener('click', () => {
      this.openCurrentPassageOnJwOrg('nwtsty');
    });
  }

  setEdition(editionId) {
    const meta = getEditionMeta(editionId);
    this.state.edition = meta.id;
    if (this.prefs) {
      this.prefs.bibleEdition = meta.id;
      this.uiState?.savePrefs(this.prefs);
    }
    this.syncEditionUI();
    this.renderPassageView();
    this.toast.show(`Edición seleccionada: ${meta.shortName}`);
  }

  syncEditionUI() {
    const meta = getEditionMeta(this.state.edition);
    document.querySelectorAll('[data-bible-edition]').forEach((btn) => {
      const match = btn.getAttribute('data-bible-edition') === meta.id;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-pressed', String(match));
    });

    const editionNameEl = document.getElementById('bible-active-edition-name');
    const editionDescEl = document.getElementById('bible-active-edition-desc');
    const editionIndexLink = document.getElementById('bible-official-index-link');

    if (editionNameEl) editionNameEl.textContent = meta.name;
    if (editionDescEl) editionDescEl.textContent = meta.description;
    if (editionIndexLink) editionIndexLink.href = meta.indexUrl;
  }

  bindHistoryAndNotesRefs() {
    document.getElementById('btn-bible-history-clear')?.addEventListener('click', () => {
      if (this.historyRepo.list().length === 0) return;
      this.modals.confirm({
        title: 'Limpiar historial de consultas',
        subtitle: 'Historial local',
        message: '¿Deseas borrar todas las consultas bíblicas recientes guardadas en este dispositivo?',
        confirmLabel: 'Limpiar historial',
        onConfirm: () => {
          this.historyRepo.clear();
          this.toast.show('Historial de consultas limpiado');
        }
      });
    });
  }

  bindConnectivityStatus() {
    if (typeof window === 'undefined') return;
    window.addEventListener('online', () => this.updateConnectivityBanner());
    window.addEventListener('offline', () => this.updateConnectivityBanner());
  }

  updateConnectivityBanner() {
    const banner = document.getElementById('bible-offline-banner');
    if (!banner) return;
    const online = PlatformBridge.isOnline();
    banner.classList.toggle('hidden', online);
  }

  /**
   * Carga un pasaje específico en la pantalla (desde búsqueda, historial o nota).
   */
  loadReference({ book, bookId, chapter = 1, verseStart = null, verseEnd = null, edition = null, fromNote = false, recordHistory = false }) {
    const resolvedBook = book || getBookById(bookId);
    if (!resolvedBook) return;

    if (edition) {
      this.state.edition = getEditionMeta(edition).id;
      this.syncEditionUI();
    }

    const safeChapter = Math.min(Math.max(parseInt(chapter, 10) || 1, 1), resolvedBook.chapters);
    this.state.selectedBook = resolvedBook;
    this.state.selectedChapter = safeChapter;
    this.state.verseStart = verseStart || null;
    this.state.verseEnd = verseEnd || null;
    if (fromNote) {
      this.state.cameFromNote = true;
    }

    const verseInput = document.getElementById('bible-verse-range-input');
    if (verseInput) {
      verseInput.value = verseStart
        ? (verseEnd && verseEnd !== verseStart ? `${verseStart}-${verseEnd}` : String(verseStart))
        : '';
    }

    const refSearchInput = document.getElementById('bible-ref-search-input');
    if (refSearchInput) {
      refSearchInput.value = this.getCurrentCanonicalRef();
      document.getElementById('btn-bible-ref-clear')?.classList.toggle('hidden', !refSearchInput.value);
    }

    this.syncReturnNoteButton();
    this.renderBooks();
    this.renderChapters();
    this.renderPassageView();

    if (recordHistory) {
      this.recordCurrentInHistory();
    }
  }

  syncReturnNoteButton() {
    const btn = document.getElementById('btn-bible-return-note');
    if (btn) {
      btn.classList.toggle('hidden', !this.state.cameFromNote);
    }
  }

  getCurrentCanonicalRef() {
    return formatCanonicalReference(
      this.state.selectedBook,
      this.state.selectedChapter,
      this.state.verseStart,
      this.state.verseEnd
    );
  }

  getCurrentVerseLabel() {
    if (this.state.verseStart && this.state.verseEnd && this.state.verseEnd !== this.state.verseStart) {
      return `Versículos ${this.state.verseStart}-${this.state.verseEnd}`;
    }
    if (this.state.verseStart) {
      return `Versículo ${this.state.verseStart}`;
    }
    return 'Capítulo completo';
  }

  recordCurrentInHistory(editionOverride = null) {
    return this.historyRepo.record({
      canonicalRef: this.getCurrentCanonicalRef(),
      bookId: this.state.selectedBook.id,
      chapter: this.state.selectedChapter,
      verseStart: this.state.verseStart,
      verseEnd: this.state.verseEnd,
      verseLabel: this.getCurrentVerseLabel(),
      edition: editionOverride || this.state.edition
    });
  }

  async openCurrentPassageOnJwOrg(editionOverride = null) {
    const edition = editionOverride || this.state.edition;
    const url = buildJwOrgReferenceUrl({
      bookId: this.state.selectedBook.id,
      chapter: this.state.selectedChapter,
      verseStart: this.state.verseStart,
      verseEnd: this.state.verseEnd,
      edition
    });

    this.recordCurrentInHistory(edition);

    if (!PlatformBridge.isOnline()) {
      this.updateConnectivityBanner();
      this.toast.show('Sin conexión a Internet. Conéctate para abrir el pasaje oficial en jw.org.', 'accent');
      return { opened: false, offline: true, url };
    }

    const res = await PlatformBridge.openExternalUrl(url);
    if (!res.opened && res.reason) {
      this.toast.show(res.reason, 'accent');
    }
    return { ...res, offline: false, url };
  }

  stepBook(delta) {
    const idx = BIBLE_BOOKS.findIndex((b) => b.id === this.state.selectedBook.id);
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= BIBLE_BOOKS.length) return;
    this.loadReference({
      book: BIBLE_BOOKS[nextIdx],
      chapter: 1,
      recordHistory: false
    });
  }

  stepChapter(delta) {
    const book = this.state.selectedBook;
    const next = this.state.selectedChapter + delta;
    if (next >= 1 && next <= book.chapters) {
      this.loadReference({ book, chapter: next, recordHistory: false });
      return;
    }

    const idx = BIBLE_BOOKS.findIndex((b) => b.id === book.id);
    if (delta > 0 && idx < BIBLE_BOOKS.length - 1) {
      this.loadReference({ book: BIBLE_BOOKS[idx + 1], chapter: 1, recordHistory: false });
    } else if (delta < 0 && idx > 0) {
      const prevBook = BIBLE_BOOKS[idx - 1];
      this.loadReference({ book: prevBook, chapter: prevBook.chapters, recordHistory: false });
    }
  }

  renderBooks() {
    const container = document.getElementById('bible-books-list');
    if (!container) return;

    const queryNorm = this.state.bookFilter
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    const filtered = BIBLE_BOOKS.filter((book) => {
      if (this.state.testament !== 'ALL' && book.testament !== this.state.testament) {
        return false;
      }
      if (!queryNorm) return true;
      const aliasHit = (book.aliases || []).some((a) => a.includes(queryNorm));
      return book.normalizedName.includes(queryNorm) || aliasHit;
    });

    container.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'grid-column: 1 / -1; padding: 0.75rem; font-size: 0.8rem; color: var(--text-secondary); text-align: center;';
      empty.textContent = 'No se encontraron libros con esa búsqueda.';
      container.appendChild(empty);
      return;
    }

    filtered.forEach((book) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bible-book-btn ${this.state.selectedBook.id === book.id ? 'is-active' : ''}`;
      btn.textContent = book.name;
      btn.title = `${book.name} (${book.chapters} capítulos)`;
      btn.addEventListener('click', () => {
        this.loadReference({ book, chapter: 1, recordHistory: false });
      });
      container.appendChild(btn);
    });
  }

  renderChapters() {
    const grid = document.getElementById('bible-chapters-grid');
    const label = document.getElementById('bible-chapters-label');
    if (!grid) return;

    const book = this.state.selectedBook;
    if (label) {
      label.textContent = `Capítulos de ${book.name} (${book.chapters})`;
    }

    grid.innerHTML = '';
    for (let ch = 1; ch <= book.chapters; ch += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bible-chapter-btn ${this.state.selectedChapter === ch ? 'is-active' : ''}`;
      btn.textContent = String(ch);
      btn.addEventListener('click', () => {
        this.loadReference({ book, chapter: ch, recordHistory: false });
      });
      grid.appendChild(btn);
    }
  }

  renderPassageView() {
    const book = this.state.selectedBook;
    const chapter = this.state.selectedChapter;
    const totalVerses = getVerseCount(book.id, chapter);
    const canonicalRef = this.getCurrentCanonicalRef();
    const verseLabel = this.getCurrentVerseLabel();
    const edMeta = getEditionMeta(this.state.edition);
    const jwUrl = buildJwOrgReferenceUrl({
      bookId: book.id,
      chapter,
      verseStart: this.state.verseStart,
      verseEnd: this.state.verseEnd,
      edition: edMeta.id
    });
    const studyUrl = buildJwOrgReferenceUrl({
      bookId: book.id,
      chapter,
      verseStart: this.state.verseStart,
      verseEnd: this.state.verseEnd,
      edition: 'nwtsty'
    });

    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setText('bible-reader-title', canonicalRef);
    setText('bible-reader-subtitle', `${totalVerses} versículos en ${book.name} ${chapter} · ${verseLabel}`);
    setText('bible-book-testament-badge', book.testament === 'AT' ? 'Escrituras Hebreas' : 'Escrituras Griegas');
    setText('bible-book-abbrev-badge', book.abbrev);
    setText('bible-reader-edition-badge', edMeta.shortName);
    setText('bible-reader-ref-preview', canonicalRef);
    setText('bible-reader-translation-preview', edMeta.name);

    const directLink = document.getElementById('bible-jw-direct-link');
    if (directLink) directLink.href = jwUrl;

    const studyLink = document.getElementById('bible-study-direct-link');
    if (studyLink) studyLink.href = studyUrl;

    const prevBookBtn = document.getElementById('btn-bible-prev-book');
    const nextBookBtn = document.getElementById('btn-bible-next-book');
    const prevChBtn = document.getElementById('btn-bible-prev-chapter');
    const nextChBtn = document.getElementById('btn-bible-next-chapter');

    if (prevBookBtn) prevBookBtn.disabled = book.id === 1;
    if (nextBookBtn) nextBookBtn.disabled = book.id === 66;
    if (prevChBtn) prevChBtn.disabled = book.id === 1 && chapter === 1;
    if (nextChBtn) nextChBtn.disabled = book.id === 66 && chapter === book.chapters;
  }

  renderNoteReferences() {
    const container = document.getElementById('bible-note-refs-list');
    if (!container || !this.notesRepo) return;

    const notes = this.notesRepo.listNotes().data || [];
    const seen = new Set();
    const collected = [];

    for (const note of notes) {
      const refs = [...(note.references || [])];
      if (note.mainBibleText?.ref) refs.unshift(note.mainBibleText.ref);
      for (const ref of refs) {
        const parsed = parseSingleReference(ref);
        if (parsed && parsed.valid && !seen.has(parsed.canonicalRef)) {
          seen.add(parsed.canonicalRef);
          collected.push(parsed);
        }
      }
    }

    container.innerHTML = '';
    if (collected.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'bible-aux-empty';
      empty.textContent = 'Las citas que escribas en tus notas aparecerán aquí para consultarlas rápidamente.';
      container.appendChild(empty);
      return;
    }

    collected.slice(0, 18).forEach((parsed) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'bible-ref-chip';
      chip.textContent = parsed.canonicalRef;
      chip.title = `Consultar ${parsed.canonicalRef}`;
      chip.addEventListener('click', () => {
        this.loadReference({
          book: parsed.book,
          chapter: parsed.chapter,
          verseStart: parsed.verseStart,
          verseEnd: parsed.verseEnd,
          recordHistory: true
        });
      });
      container.appendChild(chip);
    });
  }

  renderHistory() {
    const container = document.getElementById('bible-history-list');
    const clearBtn = document.getElementById('btn-bible-history-clear');
    if (!container || !this.historyRepo) return;

    const items = this.historyRepo.list();
    if (clearBtn) clearBtn.disabled = items.length === 0;

    container.innerHTML = '';
    if (items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'bible-aux-empty';
      empty.textContent = 'Aún no has consultado pasajes en esta sesión.';
      container.appendChild(empty);
      return;
    }

    items.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'bible-history-item';
      row.innerHTML = `
        <button type="button" class="bible-history-open">
          <span class="bible-history-ref">${escapeHtml(item.canonicalRef)}</span>
          <span class="bible-history-meta">${escapeHtml(item.editionLabel)} · ${escapeHtml(formatRelativeDateTime(item.consultedAt))}</span>
        </button>
        <button type="button" class="btn-icon bible-history-remove" aria-label="Eliminar consulta" title="Eliminar del historial">
          ${ICONS.x(15)}
        </button>
      `;

      row.querySelector('.bible-history-open')?.addEventListener('click', () => {
        this.loadReference({
          bookId: item.bookId,
          chapter: item.chapter,
          verseStart: item.verseStart,
          verseEnd: item.verseEnd,
          edition: item.edition,
          recordHistory: true
        });
      });

      row.querySelector('.bible-history-remove')?.addEventListener('click', () => {
        this.historyRepo.remove(item.id);
        this.toast.show('Consulta eliminada del historial');
      });

      container.appendChild(row);
    });
  }
}
