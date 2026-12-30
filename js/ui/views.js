/**
 * Controlador de navegación y pantallas funcionales de TeoNotas 2.0 (Fase 3).
 */

import { getMeetingTypeMeta } from '../core/meeting-types.js';
import { PlatformBridge } from '../core/platform.js';
import { escapeHtml, formatRelativeDateTime } from '../core/sanitize.js';
import { NoteEditorController } from '../editor/note-editor.js';
import { ExportService } from '../export/export-service.js';
import { BibleViewController } from './bible-view.js';
import { ExportModalController } from './export-modal.js';
import { ICONS } from './icons.js';
import { LibraryViewController } from './library-view.js';
import { createNoteCardElement } from './note-card.js';
import { BibleReferenceModal } from './reference-modal.js';

const VIEW_TITLES = {
  home: 'Inicio',
  editor: 'Nueva nota',
  notes: 'Mi biblioteca',
  bible: 'Consultar Biblia',
  settings: 'Configuración'
};

export class ViewsController {
  constructor({ uiState, notesRepo, collectionsRepo, bibleHistoryRepo, storageEngine = null, eventBus, themeController, toast, modals, saveIndicator }) {
    this.uiState = uiState;
    this.notesRepo = notesRepo;
    this.collectionsRepo = collectionsRepo;
    this.bibleHistoryRepo = bibleHistoryRepo;
    this.storageEngine = storageEngine;
    this.eventBus = eventBus;
    this.themeController = themeController;
    this.toast = toast;
    this.modals = modals;
    this.saveIndicator = saveIndicator;

    this.currentView = 'home';
    this.previousView = 'home';
    this.homeSearchQuery = '';
    this.homeSearchTimer = null;
    this.homeDirty = false;

    this.exportService = new ExportService({
      notesRepo: this.notesRepo,
      collectionsRepo: this.collectionsRepo
    });

    this.exportModal = new ExportModalController({
      exportService: this.exportService,
      notesRepo: this.notesRepo,
      collectionsRepo: this.collectionsRepo,
      modals: this.modals,
      toast: this.toast
    });

    this.referenceModal = new BibleReferenceModal({
      modals: this.modals,
      prefs: this.themeController.prefs,
      historyRepo: this.bibleHistoryRepo,
      toast: this.toast,
      onOpenInBible: (refData) => this.openBibleAtReference(refData),
      onCloseRestoreEditor: () => {
        if (this.currentView === 'editor') {
          this.editor.formatting?.restoreSelection();
        }
      }
    });

    this.editor = new NoteEditorController({
      notesRepo: this.notesRepo,
      themeController: this.themeController,
      toast: this.toast,
      modals: this.modals,
      saveIndicator: this.saveIndicator,
      onRequestExit: () => {
        const backTarget = this.previousView && this.previousView !== 'editor' ? this.previousView : 'home';
        this.navigateTo(backTarget);
      },
      onNavigateBible: () => {
        this.bibleView.loadReference({
          bookId: this.bibleView.state.selectedBook.id,
          chapter: this.bibleView.state.selectedChapter,
          fromNote: true
        });
        this.navigateTo('bible');
      },
      onSelectReference: (refData) => this.referenceModal.open(refData),
      onExportNote: (noteId) => this.exportModal.open({ scope: 'single', noteId })
    });

    this.bibleView = new BibleViewController({
      uiState: this.uiState,
      prefs: this.themeController.prefs,
      notesRepo: this.notesRepo,
      historyRepo: this.bibleHistoryRepo,
      eventBus: this.eventBus,
      toast: this.toast,
      modals: this.modals,
      onReturnToNote: () => {
        this.navigateTo('editor');
        setTimeout(() => {
          this.editor.writingArea?.focus();
          this.editor.formatting?.restoreSelection();
        }, 40);
      }
    });

    this.libraryView = new LibraryViewController({
      notesRepo: this.notesRepo,
      collectionsRepo: this.collectionsRepo,
      eventBus: this.eventBus,
      toast: this.toast,
      modals: this.modals,
      onCreateNote: (meetingType) => this.createNewNote(meetingType),
      onOpenNote: (id) => this.openNoteInEditor(id),
      onToggleFavorite: (id) => this.handleToggleFavorite(id),
      onExport: (opts) => this.exportModal.open(opts),
      onAfterDeleteNote: (deletedId) => {
        if (this.editor.activeNoteId === deletedId) {
          this.editor.activeNoteId = null;
          this.editor.hasPendingChanges = false;
          this.editor.clearFields(false);
        }
      }
    });
  }

  init() {
    this.bindNavigation();
    this.bindRepoEvents();
    this.initHomeView();
    this.initEditorView();
    this.initNotesView();
    this.initBibleView();
    this.initSettingsView();
    this.initProfileModal();

    this.refreshDashboardData();
    this.renderNotesLibrary();

    // Actualización periódica de saludo y fecha
    setInterval(() => this.refreshGreetingAndDate(), 60000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        this.refreshGreetingAndDate();
      } else {
        this.editor.flush();
      }
    });
    window.addEventListener('beforeunload', () => this.editor.flush());

    PlatformBridge.registerBackHandler(() => {
      const openModal = document.querySelector('.modal-backdrop:not(.hidden)');
      if (openModal) {
        openModal.classList.add('hidden');
        return;
      }
      const openDropdown = document.querySelector('.dropdown.is-open');
      if (openDropdown) {
        openDropdown.classList.remove('is-open');
        openDropdown.querySelector('.dropdown-trigger')?.setAttribute('aria-expanded', 'false');
        return;
      }
      if (this.currentView === 'editor') {
        this.editor.flush();
        const backTarget = this.previousView && this.previousView !== 'editor' ? this.previousView : 'home';
        this.navigateTo(backTarget);
        return;
      }
      if (this.currentView !== 'home') {
        this.navigateTo('home');
        return;
      }
      PlatformBridge.minimizeApp();
    });
  }

  bindRepoEvents() {
    this.eventBus?.on('notes:changed', () => {
      // Actualizar contador lateral de forma ligera y diferir render completo de Home si estamos editando
      if (this.currentView === 'home') {
        this.refreshDashboardData();
      } else {
        this.homeDirty = true;
        const sidebarCount = document.getElementById('sidebar-notes-count');
        if (sidebarCount) {
          sidebarCount.textContent = String(this.notesRepo.listNotes().data.length);
        }
      }
    });
    this.eventBus?.on('storage:migration', ({ state, message }) => {
      const statusText = document.getElementById('home-storage-status-text');
      const statusBadge = document.getElementById('home-storage-badge');
      if (statusText && message) statusText.textContent = state === 'migrating' ? 'Migrando datos...' : message;
      if (statusBadge && state === 'error') {
        statusBadge.classList.remove('badge-success');
        statusBadge.classList.add('badge-accent');
      }
      if (state === 'completed') {
        this.refreshDashboardData();
      }
    });
    this.eventBus?.on('storage:error', () => {
      const statusBadge = document.getElementById('home-storage-badge');
      const statusText = document.getElementById('home-storage-status-text');
      if (statusText) statusText.textContent = 'Error de almacenamiento';
      if (statusBadge) {
        statusBadge.classList.remove('badge-success');
        statusBadge.classList.add('badge-accent');
      }
    });
  }

  /* ------------------------------------------------------------------------
     Navegación Principal
     ------------------------------------------------------------------------ */
  bindNavigation() {
    document.querySelectorAll('[data-nav]').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const target = trigger.getAttribute('data-nav');
        if (!target) return;

        if (trigger.id === 'btn-sidebar-new-note') {
          this.createNewNote('fin_semana');
          return;
        }

        if (target === 'editor' && !this.editor.activeNoteId) {
          const notes = this.notesRepo.listNotes().data;
          if (notes.length > 0) {
            this.openNoteInEditor(notes[0].id);
          } else {
            this.createNewNote('fin_semana');
          }
          return;
        }

        this.navigateTo(target);
      });
    });
  }

  navigateTo(viewName) {
    if (!VIEW_TITLES[viewName]) return;

    if (this.currentView === 'editor' && viewName !== 'editor') {
      this.editor.flush();
    }

    if (viewName === 'editor' && this.currentView !== 'editor') {
      this.previousView = this.currentView;
    }

    this.currentView = viewName;

    document.querySelectorAll('.view-section').forEach((section) => {
      section.classList.toggle('is-active', section.id === `view-${viewName}`);
    });

    document.querySelectorAll('[data-nav]').forEach((navBtn) => {
      if (navBtn.classList.contains('nav-item') || navBtn.classList.contains('bottom-nav-btn')) {
        navBtn.classList.toggle('is-active', navBtn.getAttribute('data-nav') === viewName);
      }
    });

    const topbarTitle = document.getElementById('topbar-view-title');
    if (topbarTitle) {
      topbarTitle.textContent = VIEW_TITLES[viewName];
    }

    const scrollContainer = document.getElementById('app-views-container');
    if (scrollContainer) scrollContainer.scrollTop = 0;

    if (viewName === 'home') {
      this.refreshGreetingAndDate();
      this.refreshDashboardData();
    } else if (viewName === 'notes') {
      this.libraryView.render();
    } else if (viewName === 'bible') {
      this.bibleView.flushPendingRender?.();
    }

    if (viewName === 'editor' && this.themeController.prefs.autoFocus) {
      this.themeController.setFocusMode(true);
    } else if (viewName !== 'editor' && this.themeController.focusMode) {
      this.themeController.setFocusMode(false);
    }
  }

  /* ------------------------------------------------------------------------
     A. Inicio (Dashboard funcional)
     ------------------------------------------------------------------------ */
  initHomeView() {
    this.refreshGreetingAndDate();

    document.getElementById('btn-home-new-note')?.addEventListener('click', () => {
      this.createNewNote('fin_semana');
    });

    document.getElementById('btn-quick-new-note')?.addEventListener('click', () => {
      this.createNewNote('fin_semana');
    });

    document.getElementById('btn-home-bible')?.addEventListener('click', () => {
      this.navigateTo('bible');
    });

    document.getElementById('btn-quick-bible')?.addEventListener('click', () => {
      this.navigateTo('bible');
    });

    document.getElementById('btn-home-all-notes')?.addEventListener('click', () => {
      this.libraryView.setSubView('all');
      this.navigateTo('notes');
    });

    document.getElementById('btn-home-header-settings')?.addEventListener('click', () => {
      this.navigateTo('settings');
    });

    document.getElementById('btn-home-favorites')?.addEventListener('click', () => {
      this.libraryView.setSubView('favorites');
      this.navigateTo('notes');
    });

    document.getElementById('btn-home-personalize')?.addEventListener('click', () => {
      this.openProfileModal();
    });

    document.querySelectorAll('[data-start-template]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.getAttribute('data-start-template') || 'fin_semana';
        this.createNewNote(type);
      });
    });

    // Buscador rápido en Dashboard
    const homeSearchInput = document.getElementById('home-search-input');
    const homeSearchClear = document.getElementById('btn-home-search-clear');

    homeSearchInput?.addEventListener('input', (e) => {
      this.homeSearchQuery = e.target.value;
      homeSearchClear?.classList.toggle('hidden', !this.homeSearchQuery.trim());
      clearTimeout(this.homeSearchTimer);
      this.homeSearchTimer = setTimeout(() => {
        this.renderHomeSearchResults();
      }, 140);
    });

    homeSearchClear?.addEventListener('click', () => {
      clearTimeout(this.homeSearchTimer);
      if (homeSearchInput) homeSearchInput.value = '';
      this.homeSearchQuery = '';
      homeSearchClear.classList.add('hidden');
      this.renderHomeSearchResults();
      homeSearchInput?.focus();
    });
  }

  refreshGreetingAndDate() {
    const userName = this.uiState.getUserName();
    const hour = new Date().getHours();
    let timeSalutation = 'Buenos días';
    if (hour >= 12 && hour < 19) timeSalutation = 'Buenas tardes';
    else if (hour >= 19 || hour < 6) timeSalutation = 'Buenas noches';

    const greetingEl = document.getElementById('home-greeting-text');
    if (greetingEl) {
      greetingEl.textContent = userName ? `${timeSalutation}, ${userName}` : `${timeSalutation} · TeoNotas`;
    }

    const dateEl = document.getElementById('home-current-date');
    if (dateEl) {
      try {
        const formatted = new Intl.DateTimeFormat('es-ES', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        }).format(new Date());
        dateEl.textContent = formatted.charAt(0).toUpperCase() + formatted.slice(1);
      } catch {
        dateEl.textContent = new Date().toLocaleDateString();
      }
    }
  }

  refreshDashboardData() {
    const loadingEl = document.getElementById('home-loading-indicator');
    loadingEl?.classList.remove('hidden');

    const storageStatus = this.notesRepo.getStorageStatus();
    const statusBadge = document.getElementById('home-storage-badge');
    const statusText = document.getElementById('home-storage-status-text');
    const settingsEngineLabel = document.getElementById('settings-storage-engine-label');
    if (statusText) statusText.textContent = storageStatus.label;
    if (settingsEngineLabel) {
      settingsEngineLabel.textContent = `PWA Offline-First · ${storageStatus.engineName || 'Almacenamiento local'}`;
    }
    if (statusBadge) {
      statusBadge.classList.toggle('badge-success', storageStatus.available);
      statusBadge.classList.toggle('badge-accent', !storageStatus.available);
    }

    const listRes = this.notesRepo.listNotes();
    const errorBanner = document.getElementById('home-storage-error');
    if (errorBanner) {
      if (!listRes.ok && listRes.error) {
        errorBanner.textContent = listRes.error;
        errorBanner.classList.remove('hidden');
      } else {
        errorBanner.classList.add('hidden');
      }
    }

    const notes = listRes.data;
    const stats = this.notesRepo.getStats(notes);
    this.homeDirty = false;

    const sidebarCount = document.getElementById('sidebar-notes-count');
    if (sidebarCount) sidebarCount.textContent = String(stats.totalNotes);

    const totalEl = document.getElementById('stat-total-notes');
    const monthEl = document.getElementById('stat-month-notes');
    const favEl = document.getElementById('stat-favorite-notes');
    const lastTitleEl = document.getElementById('stat-last-note-title');
    const lastTimeEl = document.getElementById('stat-last-note-time');

    if (totalEl) totalEl.textContent = String(stats.totalNotes);
    if (monthEl) monthEl.textContent = String(stats.notesThisMonth);
    if (favEl) favEl.textContent = String(stats.favoriteNotes);

    if (lastTitleEl && lastTimeEl) {
      if (stats.lastModifiedNote) {
        lastTitleEl.textContent = stats.lastModifiedNote.title?.trim() || 'Nota sin título';
        lastTimeEl.textContent = formatRelativeDateTime(stats.lastModifiedNote.updatedAt);
      } else {
        lastTitleEl.textContent = 'Sin notas aún';
        lastTimeEl.textContent = '—';
      }
    }

    this.renderHomeRecentNotes(notes);
    this.renderHomeSearchResults(notes);

    loadingEl?.classList.add('hidden');
  }

  renderHomeRecentNotes(notesList = null) {
    const slot = document.getElementById('home-recent-notes-slot');
    if (!slot) return;

    const notes = notesList || this.notesRepo.listNotes().data;
    slot.innerHTML = '';

    if (notes.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = `
        <div class="empty-state-icon">${ICONS.note(24)}</div>
        <h4 class="empty-state-title">Tu cuaderno está listo para empezar</h4>
        <p class="empty-state-desc">
          Aún no tienes apuntes guardados en este dispositivo. Crea tu primera nota para verla aquí y retomar tus puntos cuando quieras.
        </p>
        <button type="button" class="btn btn-primary" id="btn-empty-home-create">
          ${ICONS.plus(16)}
          <span>Crear primera nota</span>
        </button>
      `;
      slot.appendChild(empty);
      slot.querySelector('#btn-empty-home-create')?.addEventListener('click', () => {
        this.createNewNote('fin_semana');
      });
      return;
    }

    const listWrap = document.createElement('div');
    listWrap.className = 'recent-notes-list';

    notes.slice(0, 5).forEach((note) => {
      listWrap.appendChild(
        createNoteCardElement(note, {
          onOpen: (id) => this.openNoteInEditor(id),
          onToggleFavorite: (id) => this.handleToggleFavorite(id),
          onExport: (targetNote) => this.exportModal.open({ scope: 'single', noteId: targetNote.id })
        })
      );
    });

    slot.appendChild(listWrap);
  }

  renderHomeSearchResults(notesList = null) {
    const panel = document.getElementById('home-search-results');
    if (!panel) return;

    const query = this.homeSearchQuery.trim();
    if (!query) {
      panel.classList.add('hidden');
      panel.innerHTML = '';
      return;
    }

    panel.classList.remove('hidden');
    const matches = this.notesRepo.searchNotes(query, notesList, { collectionsRepo: this.collectionsRepo });
    panel.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'section-header';
    header.style.marginBottom = '0';
    header.innerHTML = `
      <span class="field-label">${matches.length} resultado(s) para «${escapeHtml(query)}»</span>
      <button type="button" class="btn btn-ghost btn-sm" id="btn-home-search-reset">Cerrar resultados</button>
    `;
    panel.appendChild(header);
    header.querySelector('#btn-home-search-reset')?.addEventListener('click', () => {
      const input = document.getElementById('home-search-input');
      if (input) input.value = '';
      document.getElementById('btn-home-search-clear')?.classList.add('hidden');
      this.homeSearchQuery = '';
      this.renderHomeSearchResults();
    });

    if (matches.length === 0) {
      const empty = document.createElement('p');
      empty.style.cssText = 'font-size:0.875rem;color:var(--text-secondary);padding:0.5rem 0;';
      empty.textContent = 'No se encontraron notas por título, contenido, tipo de reunión o referencia bíblica.';
      panel.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.className = 'recent-notes-list';
    matches.slice(0, 8).forEach((note) => {
      list.appendChild(
        createNoteCardElement(note, {
          onOpen: (id) => this.openNoteInEditor(id),
          onToggleFavorite: (id) => this.handleToggleFavorite(id)
        })
      );
    });
    panel.appendChild(list);
  }

  /* ------------------------------------------------------------------------
     Creación, Apertura y Favoritos
     ------------------------------------------------------------------------ */
  createNewNote(meetingType = 'fin_semana') {
    const created = this.editor.createNewNote(meetingType);
    if (!created) return null;

    this.navigateTo('editor');
    const titleEl = document.getElementById('editor-title-input');
    setTimeout(() => titleEl?.focus(), 60);

    this.toast.show(`Nueva nota lista (${getMeetingTypeMeta(meetingType).shortLabel})`);
    return created;
  }

  openNoteInEditor(noteId) {
    this.editor.flush();
    const note = this.notesRepo.getById(noteId);
    if (!note) {
      this.toast.show('La nota seleccionada no está disponible', 'accent');
      return;
    }

    this.editor.loadNote(note);
    this.navigateTo('editor');
  }

  handleToggleFavorite(noteId) {
    const res = this.notesRepo.toggleFavorite(noteId);
    if (!res.ok || !res.data) {
      this.toast.show(res.error || 'No se pudo actualizar favoritos', 'accent');
      return;
    }

    if (this.editor.activeNoteId === noteId) {
      this.editor.syncFavoriteButton(res.data.isFavorite);
    }

    this.toast.show(res.data.isFavorite ? 'Añadida a favoritas' : 'Quitada de favoritas');
  }

  /* ------------------------------------------------------------------------
     B. Editor (Delegado a NoteEditorController)
     ------------------------------------------------------------------------ */
  initEditorView() {
    this.referenceModal.init();
    this.editor.init();
  }

  openBibleAtReference(refData) {
    if (!refData?.book) return;
    this.editor.flush();
    const verseStart = refData.verses?.[0] || null;
    const verseEnd = refData.verses?.length > 1 ? refData.verses[refData.verses.length - 1] : null;
    this.bibleView.loadReference({
      book: refData.book,
      chapter: refData.chapter || 1,
      verseStart,
      verseEnd,
      fromNote: true,
      recordHistory: true
    });
    this.navigateTo('bible');
  }

  /* ------------------------------------------------------------------------
     C. Mi biblioteca (Delegado a LibraryViewController)
     ------------------------------------------------------------------------ */
  initNotesView() {
    this.libraryView.init();
  }

  renderNotesLibrary() {
    this.libraryView.render();
  }

  /* ------------------------------------------------------------------------
     D. Consultar Biblia (Delegado a BibleViewController)
     ------------------------------------------------------------------------ */
  initBibleView() {
    this.bibleView.init();
  }

  /* ------------------------------------------------------------------------
     E. Configuración
     ------------------------------------------------------------------------ */
  initSettingsView() {
    document.querySelectorAll('[data-theme-select]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const theme = btn.getAttribute('data-theme-select');
        this.themeController.applyTheme(theme);
        const names = { light: 'Tema claro', dark: 'Tema oscuro', sepia: 'Tema sepia' };
        this.toast.show(`${names[theme] || 'Tema'} aplicado`);
      });
    });

    document.getElementById('settings-font-family')?.addEventListener('change', (e) => {
      this.themeController.applyFontFamily(e.target.value);
      this.toast.show('Fuente de lectura actualizada');
    });

    document.getElementById('btn-font-dec')?.addEventListener('click', () => {
      this.themeController.applyFontSize(this.themeController.prefs.fontSize - 1);
      this.toast.show(`Tamaño de letra: ${this.themeController.prefs.fontSize} px`);
    });

    document.getElementById('btn-font-inc')?.addEventListener('click', () => {
      this.themeController.applyFontSize(this.themeController.prefs.fontSize + 1);
      this.toast.show(`Tamaño de letra: ${this.themeController.prefs.fontSize} px`);
    });

    const autoSaveToggle = document.getElementById('pref-autosave');
    if (autoSaveToggle) {
      autoSaveToggle.checked = this.themeController.prefs.autoSaveVisual;
      autoSaveToggle.addEventListener('change', (e) => {
        this.themeController.prefs.autoSaveVisual = e.target.checked;
        this.uiState.savePrefs(this.themeController.prefs);
        this.toast.show(e.target.checked ? 'Indicador automático activado' : 'Indicador automático desactivado');
      });
    }

    const autoFocusToggle = document.getElementById('pref-focus-auto');
    if (autoFocusToggle) {
      autoFocusToggle.checked = this.themeController.prefs.autoFocus;
      autoFocusToggle.addEventListener('change', (e) => {
        this.themeController.prefs.autoFocus = e.target.checked;
        this.uiState.savePrefs(this.themeController.prefs);
        this.toast.show(e.target.checked ? 'Modo enfoque automático activado' : 'Modo enfoque automático desactivado');
      });
    }

    document.getElementById('btn-toggle-focus')?.addEventListener('click', () => {
      const enabled = this.themeController.toggleFocusMode();
      this.toast.show(enabled ? 'Modo enfoque activado' : 'Modo enfoque desactivado');
    });

    document.getElementById('btn-settings-export')?.addEventListener('click', () => {
      this.openInfoModal(
        'Exportar respaldo local',
        'Preparado en repositorio',
        'Las notas ya están almacenadas en el repositorio local unificado. La descarga y restauración avanzada de archivos JSON se completará en la fase de biblioteca.'
      );
    });

    document.getElementById('btn-settings-import')?.addEventListener('click', () => {
      this.openInfoModal(
        'Restaurar respaldo local',
        'Preparado en repositorio',
        'La importación y fusión de respaldos JSON se habilitará en la fase de biblioteca, manteniendo compatibilidad con notas previas.'
      );
    });
  }

  /* ------------------------------------------------------------------------
     Modales
     ------------------------------------------------------------------------ */
  initProfileModal() {
    document.getElementById('btn-open-profile-modal')?.addEventListener('click', () => {
      this.openProfileModal();
    });

    document.getElementById('form-profile-name')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('input-profile-name');
      const saved = this.uiState.saveUserName(input?.value || '');
      this.refreshGreetingAndDate();
      this.modals.close('modal-profile');
      this.toast.show(saved ? `Saludo actualizado para ${saved}` : 'Saludo neutro restaurado');
    });
  }

  openProfileModal() {
    const input = document.getElementById('input-profile-name');
    if (input) input.value = this.uiState.getUserName();
    this.modals.open('modal-profile');
  }

  openInfoModal(title, subtitle, message) {
    const titleEl = document.getElementById('modal-info-title');
    const subEl = document.getElementById('modal-info-subtitle');
    const msgEl = document.getElementById('modal-info-message');
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = subtitle;
    if (msgEl) msgEl.textContent = message;
    this.modals.open('modal-info');
  }
}
