/**
 * Controlador completo de "Mi biblioteca" (TeoNotas 2.0 — Fase 7).
 * Gestiona vistas (Todas, Recientes, Favoritas, Carpetas, Categorías),
 * carpetas, categorías, etiquetas, búsqueda avanzada, filtros combinables y ordenamiento.
 */

import { COLLECTION_COLORS } from '../core/collections-repository.js';
import { getMeetingTypeMeta } from '../core/meeting-types.js';
import { escapeHtml, normalizeText } from '../core/sanitize.js';
import { ICONS } from './icons.js';
import { createNoteCardElement } from './note-card.js';

const PAGE_SIZE = 24;

export class LibraryViewController {
  constructor({
    notesRepo,
    collectionsRepo,
    eventBus,
    toast,
    modals,
    onCreateNote,
    onOpenNote,
    onToggleFavorite,
    onExport,
    onAfterDeleteNote
  }) {
    this.notesRepo = notesRepo;
    this.collectionsRepo = collectionsRepo;
    this.eventBus = eventBus;
    this.toast = toast;
    this.modals = modals;
    this.onCreateNote = onCreateNote || (() => {});
    this.onOpenNote = onOpenNote || (() => {});
    this.onToggleFavorite = onToggleFavorite || (() => {});
    this.onExport = onExport || (() => {});
    this.onAfterDeleteNote = onAfterDeleteNote || (() => {});

    this.state = {
      subView: 'all', // 'all' | 'recent' | 'favorites' | 'folders' | 'categories'
      search: '',
      date: 'all',
      meetingType: 'all',
      categoryId: 'all',
      folderId: 'all', // 'all' | 'unassigned' | folder.id
      tag: 'all',
      speaker: 'all',
      reference: '',
      favoritesOnly: false,
      sort: 'updated',
      layout: 'grid',
      visibleLimit: PAGE_SIZE
    };

    this.selectionMode = false;
    this.selectedNoteIds = new Set();
    this.lastFilteredNotes = [];
    this.isDirty = false;

    this.searchTimer = null;
    this.editingFolderId = null;
    this.editingCategoryId = null;
    this.classifyingNoteId = null;
    this.selectedFolderColor = COLLECTION_COLORS[0];
    this.selectedCategoryColor = COLLECTION_COLORS[0];
    this.isBound = false;
  }

  init() {
    if (this.isBound) return;
    this.isBound = true;

    this.bindHeaderAndTabs();
    this.bindSearchAndFilters();
    this.bindCollectionForms();
    this.bindClassifyModal();

    this.eventBus?.on('notes:changed', () => this.renderIfVisible());
    this.eventBus?.on('collections:changed', () => this.renderIfVisible());

    this.render();
  }

  renderIfVisible() {
    const viewEl = typeof document !== 'undefined' ? document.getElementById('view-notes') : null;
    if (viewEl && !viewEl.classList.contains('is-active')) {
      this.isDirty = true;
      return;
    }
    this.render();
  }

  bindHeaderAndTabs() {
    document.getElementById('btn-notes-new-note')?.addEventListener('click', () => {
      this.onCreateNote('fin_semana');
    });

    document.getElementById('btn-lib-focus-search')?.addEventListener('click', () => {
      const input = document.getElementById('notes-search-input');
      input?.focus();
      input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    document.getElementById('btn-lib-export')?.addEventListener('click', () => {
      this.openContextualExport();
    });

    document.getElementById('btn-lib-toggle-select')?.addEventListener('click', () => {
      this.selectionMode = !this.selectionMode;
      if (!this.selectionMode) {
        this.selectedNoteIds.clear();
      }
      this.render();
    });

    document.getElementById('btn-lib-select-all-visible')?.addEventListener('click', () => {
      this.lastFilteredNotes.forEach((n) => this.selectedNoteIds.add(n.id));
      this.render();
    });

    document.getElementById('btn-lib-clear-selection')?.addEventListener('click', () => {
      this.selectedNoteIds.clear();
      this.render();
    });

    document.getElementById('btn-lib-export-selected')?.addEventListener('click', () => {
      if (this.selectedNoteIds.size === 0) {
        this.toast.show('Selecciona al menos una nota para exportar', 'accent');
        return;
      }
      this.onExport({
        scope: 'selected',
        selectedIds: Array.from(this.selectedNoteIds)
      });
    });

    document.querySelectorAll('[data-lib-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const nextTab = tab.getAttribute('data-lib-tab');
        this.setSubView(nextTab);
      });
    });

    document.getElementById('btn-lib-toggle-filters')?.addEventListener('click', () => {
      const panel = document.getElementById('lib-advanced-filters');
      const btn = document.getElementById('btn-lib-toggle-filters');
      if (!panel) return;
      const willOpen = panel.classList.contains('is-collapsed-mobile');
      panel.classList.toggle('is-collapsed-mobile', !willOpen);
      btn?.setAttribute('aria-expanded', String(willOpen));
    });
  }

  setSubView(subView) {
    if (!['all', 'recent', 'favorites', 'folders', 'categories'].includes(subView)) return;
    this.state.subView = subView;
    this.state.visibleLimit = PAGE_SIZE;

    if (subView === 'favorites') {
      this.state.favoritesOnly = true;
    } else if (subView === 'all') {
      this.state.favoritesOnly = false;
    }

    this.syncControlsUI();
    this.render();
  }

  bindSearchAndFilters() {
    const searchInput = document.getElementById('notes-search-input');
    const clearBtn = document.getElementById('btn-notes-search-clear');

    searchInput?.addEventListener('input', (e) => {
      const val = e.target.value;
      clearBtn?.classList.toggle('hidden', !val.trim());
      clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => {
        this.state.search = val.trim();
        this.state.visibleLimit = PAGE_SIZE;
        this.render();
      }, 140);
    });

    clearBtn?.addEventListener('click', () => {
      clearTimeout(this.searchTimer);
      if (searchInput) searchInput.value = '';
      this.state.search = '';
      clearBtn.classList.add('hidden');
      this.render();
      searchInput?.focus();
    });

    const bindSelect = (id, key) => {
      document.getElementById(id)?.addEventListener('change', (e) => {
        this.state[key] = e.target.value;
        this.state.visibleLimit = PAGE_SIZE;
        this.render();
      });
    };

    bindSelect('notes-category-select', 'meetingType');
    bindSelect('lib-filter-category', 'categoryId');
    bindSelect('lib-filter-folder', 'folderId');
    bindSelect('lib-filter-tag', 'tag');
    bindSelect('lib-filter-speaker', 'speaker');
    bindSelect('notes-date-select', 'date');
    bindSelect('notes-sort-select', 'sort');

    document.getElementById('lib-filter-reference')?.addEventListener('input', (e) => {
      this.state.reference = e.target.value.trim();
      this.state.visibleLimit = PAGE_SIZE;
      this.render();
    });

    document.getElementById('btn-notes-favorites-toggle')?.addEventListener('click', () => {
      this.state.favoritesOnly = !this.state.favoritesOnly;
      this.state.visibleLimit = PAGE_SIZE;
      this.render();
    });

    document.querySelectorAll('[data-notes-layout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.layout = btn.getAttribute('data-notes-layout');
        this.render();
      });
    });

    document.getElementById('btn-notes-reset-filters')?.addEventListener('click', () => {
      this.resetFilters();
      this.toast.show('Filtros restablecidos');
    });
  }

  resetFilters() {
    clearTimeout(this.searchTimer);
    this.state = {
      ...this.state,
      search: '',
      date: 'all',
      meetingType: 'all',
      categoryId: 'all',
      folderId: 'all',
      tag: 'all',
      speaker: 'all',
      reference: '',
      favoritesOnly: this.state.subView === 'favorites',
      visibleLimit: PAGE_SIZE
    };

    const searchInput = document.getElementById('notes-search-input');
    if (searchInput) searchInput.value = '';
    document.getElementById('btn-notes-search-clear')?.classList.add('hidden');
    const refInput = document.getElementById('lib-filter-reference');
    if (refInput) refInput.value = '';

    this.render();
  }

  /* ------------------------------------------------------------------------
     Gestión de Carpetas y Categorías
     ------------------------------------------------------------------------ */
  bindCollectionForms() {
    document.getElementById('btn-lib-new-folder')?.addEventListener('click', () => {
      this.openFolderModal(null);
    });

    document.getElementById('btn-lib-new-category')?.addEventListener('click', () => {
      this.openCategoryModal(null);
    });

    document.getElementById('form-folder-edit')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('input-folder-name')?.value || '';
      const res = this.editingFolderId
        ? this.collectionsRepo.renameFolder(this.editingFolderId, name, this.selectedFolderColor)
        : this.collectionsRepo.createFolder({ name, color: this.selectedFolderColor });

      if (!res.ok) {
        this.toast.show(res.error || 'No se pudo guardar la carpeta', 'accent');
        return;
      }

      this.modals.close('modal-folder-form');
      this.toast.show(this.editingFolderId ? 'Carpeta actualizada' : `Carpeta «${res.data.name}» creada`);
    });

    document.getElementById('form-category-edit')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('input-category-name')?.value || '';
      const res = this.editingCategoryId
        ? this.collectionsRepo.updateCategory(this.editingCategoryId, { name, color: this.selectedCategoryColor })
        : this.collectionsRepo.createCategory({ name, color: this.selectedCategoryColor });

      if (!res.ok) {
        this.toast.show(res.error || 'No se pudo guardar la categoría', 'accent');
        return;
      }

      this.modals.close('modal-category-form');
      this.toast.show(this.editingCategoryId ? 'Categoría actualizada' : `Categoría «${res.data.name}» creada`);
    });
  }

  renderColorPalette(containerId, currentColor, onPick) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';

    COLLECTION_COLORS.forEach((hex) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `color-swatch-btn ${currentColor === hex ? 'is-active' : ''}`;
      btn.style.backgroundColor = hex;
      btn.setAttribute('aria-label', `Color ${hex}`);
      btn.addEventListener('click', () => {
        onPick(hex);
        this.renderColorPalette(containerId, hex, onPick);
      });
      container.appendChild(btn);
    });
  }

  openFolderModal(folder = null) {
    this.editingFolderId = folder ? folder.id : null;
    this.selectedFolderColor = folder?.color || COLLECTION_COLORS[0];

    const titleEl = document.getElementById('modal-folder-title');
    const nameInput = document.getElementById('input-folder-name');
    if (titleEl) titleEl.textContent = folder ? 'Renombrar carpeta' : 'Nueva carpeta';
    if (nameInput) nameInput.value = folder ? folder.name : '';

    this.renderColorPalette('folder-color-palette', this.selectedFolderColor, (hex) => {
      this.selectedFolderColor = hex;
    });
    this.modals.open('modal-folder-form');
  }

  openCategoryModal(category = null) {
    this.editingCategoryId = category ? category.id : null;
    this.selectedCategoryColor = category?.color || COLLECTION_COLORS[0];

    const titleEl = document.getElementById('modal-category-title');
    const nameInput = document.getElementById('input-category-name');
    if (titleEl) titleEl.textContent = category ? 'Editar categoría' : 'Nueva categoría';
    if (nameInput) nameInput.value = category ? category.name : '';

    this.renderColorPalette('category-color-palette', this.selectedCategoryColor, (hex) => {
      this.selectedCategoryColor = hex;
    });
    this.modals.open('modal-category-form');
  }

  requestDeleteFolder(folder) {
    this.modals.confirm({
      title: 'Eliminar carpeta',
      subtitle: 'Las notas se conservarán',
      message: `¿Eliminar la carpeta «${folder.name}»? Las notas que contiene no se borrarán; pasarán automáticamente a «Sin carpeta».`,
      confirmLabel: 'Eliminar carpeta',
      onConfirm: () => {
        const res = this.collectionsRepo.deleteFolder(folder.id, this.notesRepo);
        if (!res.ok) {
          this.toast.show(res.error || 'No se pudo eliminar la carpeta', 'accent');
          return;
        }
        if (this.state.folderId === folder.id) {
          this.state.folderId = 'all';
        }
        this.toast.show(
          res.reassignedCount > 0
            ? `Carpeta eliminada (${res.reassignedCount} nota(s) movidas a Sin carpeta)`
            : 'Carpeta eliminada'
        );
      }
    });
  }

  requestDeleteCategory(category) {
    this.modals.confirm({
      title: 'Eliminar categoría',
      subtitle: 'Las notas se conservarán',
      message: `¿Eliminar la categoría «${category.name}»? Las notas asociadas conservarán su contenido.`,
      confirmLabel: 'Eliminar categoría',
      onConfirm: () => {
        const res = this.collectionsRepo.deleteCategory(category.id, this.notesRepo);
        if (!res.ok) {
          this.toast.show(res.error || 'No se pudo eliminar la categoría', 'accent');
          return;
        }
        if (this.state.categoryId === category.id) {
          this.state.categoryId = 'all';
        }
        this.toast.show('Categoría eliminada');
      }
    });
  }

  /* ------------------------------------------------------------------------
     Modal rápido: Mover a carpeta y Editar clasificación (sin abrir editor)
     ------------------------------------------------------------------------ */
  bindClassifyModal() {
    document.getElementById('form-note-classify')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.classifyingNoteId) return;

      const folderVal = document.getElementById('classify-folder-select')?.value || '';
      const folderId = folderVal === '' ? null : folderVal;

      const categoryIds = Array.from(
        document.querySelectorAll('#classify-categories-list input[type="checkbox"]:checked')
      ).map((cb) => cb.value);

      const rawTags = document.getElementById('classify-tags-input')?.value || '';
      const tags = Array.from(
        new Set(
          rawTags
            .split(',')
            .map((t) => t.trim().replace(/^#/, ''))
            .filter(Boolean)
        )
      );

      const res = this.notesRepo.updateNoteClassification(this.classifyingNoteId, {
        folderId,
        categoryIds,
        tags
      });

      if (!res.ok) {
        this.toast.show(res.error || 'No se pudo guardar la clasificación', 'accent');
        return;
      }

      this.modals.close('modal-note-classify');
      this.toast.show('Organización de la nota actualizada');
    });
  }

  openClassifyModal(note, focusMode = 'all') {
    this.classifyingNoteId = note.id;

    const titleEl = document.getElementById('modal-classify-title');
    const subEl = document.getElementById('modal-classify-subtitle');
    if (titleEl) titleEl.textContent = focusMode === 'folder' ? 'Mover a carpeta' : 'Editar clasificación';
    if (subEl) subEl.textContent = note.title?.trim() || 'Nota sin título';

    const folderSelect = document.getElementById('classify-folder-select');
    if (folderSelect) {
      const folders = this.collectionsRepo.listFolders();
      folderSelect.innerHTML = '<option value="">Sin carpeta</option>';
      folders.forEach((f) => {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = f.name;
        folderSelect.appendChild(opt);
      });
      folderSelect.value = note.folderId || '';
    }

    const catsContainer = document.getElementById('classify-categories-list');
    if (catsContainer) {
      const categories = this.collectionsRepo.listCategories();
      const activeIds = new Set(note.categoryIds || []);
      catsContainer.innerHTML = '';

      if (categories.length === 0) {
        catsContainer.innerHTML = '<span class="bible-aux-empty">No hay categorías creadas todavía.</span>';
      } else {
        categories.forEach((cat) => {
          const label = document.createElement('label');
          label.className = 'classify-cat-option';
          label.innerHTML = `
            <input type="checkbox" value="${escapeHtml(cat.id)}" ${activeIds.has(cat.id) ? 'checked' : ''}>
            <span class="color-dot" style="background:${escapeHtml(cat.color)};"></span>
            <span>${escapeHtml(cat.name)}</span>
          `;
          catsContainer.appendChild(label);
        });
      }
    }

    const tagsInput = document.getElementById('classify-tags-input');
    if (tagsInput) {
      tagsInput.value = (note.tags || []).join(', ');
    }

    this.modals.open('modal-note-classify');
  }

  /* ------------------------------------------------------------------------
     Filtrado, Ordenamiento y Renderizado
     ------------------------------------------------------------------------ */
  getFilteredNotes(allNotes) {
    let notes = [...allNotes];
    const {
      subView,
      search,
      date,
      meetingType,
      categoryId,
      folderId,
      tag,
      speaker,
      reference,
      favoritesOnly,
      sort
    } = this.state;

    if (subView === 'recent') {
      const thirtyDaysAgo = Date.now() - 30 * 86400000;
      notes = notes.filter((n) => new Date(n.updatedAt).getTime() >= thirtyDaysAgo);
    }

    if (subView === 'favorites' || favoritesOnly) {
      notes = notes.filter((n) => n.isFavorite);
    }

    if (search) {
      notes = this.notesRepo.searchNotes(search, notes, { collectionsRepo: this.collectionsRepo });
    }

    if (meetingType !== 'all') {
      notes = notes.filter((n) => n.meetingType === meetingType);
    }

    if (categoryId !== 'all') {
      notes = notes.filter((n) => (n.categoryIds || []).includes(categoryId));
    }

    if (folderId === 'unassigned') {
      notes = notes.filter((n) => !n.folderId);
    } else if (folderId !== 'all') {
      notes = notes.filter((n) => n.folderId === folderId);
    }

    if (tag !== 'all') {
      const normTag = normalizeText(tag);
      notes = notes.filter((n) => (n.tags || []).some((t) => normalizeText(t) === normTag));
    }

    if (speaker !== 'all') {
      const normSpeaker = normalizeText(speaker);
      notes = notes.filter((n) => normalizeText(n.speaker) === normSpeaker);
    }

    if (reference) {
      const normRef = normalizeText(reference);
      notes = notes.filter((n) => {
        const refs = [...(n.references || []), n.mainBibleText?.ref || ''];
        return refs.some((r) => normalizeText(r).includes(normRef));
      });
    }

    if (date !== 'all') {
      const now = new Date();
      notes = notes.filter((n) => {
        const d = new Date(n.meetingDate ? `${n.meetingDate}T12:00:00` : n.createdAt);
        if (Number.isNaN(d.getTime())) return false;
        if (date === 'today') return d.toDateString() === now.toDateString();
        if (date === 'week') return now.getTime() - d.getTime() <= 7 * 86400000;
        if (date === 'month') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        if (date === 'year') return d.getFullYear() === now.getFullYear();
        return true;
      });
    }

    // Ordenamiento
    if (sort === 'oldest') {
      notes.sort((a, b) => new Date(a.meetingDate || a.createdAt) - new Date(b.meetingDate || b.createdAt));
    } else if (sort === 'recent') {
      notes.sort((a, b) => new Date(b.meetingDate || b.createdAt) - new Date(a.meetingDate || a.createdAt));
    } else if (sort === 'title') {
      notes.sort((a, b) => (a.title || 'Nota sin título').localeCompare(b.title || 'Nota sin título', 'es'));
    } else if (sort === 'favorites_first') {
      notes.sort((a, b) => {
        if (a.isFavorite && !b.isFavorite) return -1;
        if (!a.isFavorite && b.isFavorite) return 1;
        return new Date(b.updatedAt) - new Date(a.updatedAt);
      });
    } else {
      // 'updated': última modificación
      notes.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    }

    return notes;
  }

  render() {
    this.isDirty = false;
    const listRes = this.notesRepo.listNotes();
    const errorBanner = document.getElementById('lib-error-banner');
    if (errorBanner) {
      if (!listRes.ok && listRes.error) {
        errorBanner.textContent = listRes.error;
        errorBanner.classList.remove('hidden');
      } else {
        errorBanner.classList.add('hidden');
      }
    }

    const allNotes = listRes.data;
    const validIds = new Set(allNotes.map((n) => n.id));
    Array.from(this.selectedNoteIds).forEach((id) => {
      if (!validIds.has(id)) this.selectedNoteIds.delete(id);
    });

    const folders = this.collectionsRepo.listFolders();
    const categories = this.collectionsRepo.listCategories();

    this.renderLibraryStats(allNotes, categories);
    this.populateDynamicFilterSelects(allNotes, folders, categories);
    this.syncControlsUI();
    this.syncSelectionBarUI();
    this.renderFoldersSidebar(allNotes, folders);
    this.renderCategoriesManagerPanel(allNotes, categories);
    this.renderActiveFiltersStrip(folders, categories);
    this.renderNotesResults(allNotes, folders, categories);
  }

  syncSelectionBarUI() {
    const toggleBtn = document.getElementById('btn-lib-toggle-select');
    const bar = document.getElementById('lib-selection-bar');
    const countEl = document.getElementById('lib-selection-count');
    const exportSelBtn = document.getElementById('btn-lib-export-selected');

    if (toggleBtn) {
      toggleBtn.classList.toggle('is-active', this.selectionMode);
      toggleBtn.setAttribute('aria-pressed', String(this.selectionMode));
    }
    if (bar) {
      bar.classList.toggle('hidden', !this.selectionMode);
    }
    if (countEl) {
      countEl.textContent = `${this.selectedNoteIds.size} nota(s) seleccionada(s)`;
    }
    if (exportSelBtn) {
      exportSelBtn.disabled = this.selectedNoteIds.size === 0;
    }
  }

  openContextualExport() {
    if (this.selectedNoteIds.size > 0) {
      this.onExport({
        scope: 'selected',
        selectedIds: Array.from(this.selectedNoteIds)
      });
      return;
    }
    if (this.state.subView === 'favorites' || this.state.favoritesOnly) {
      this.onExport({ scope: 'favorites' });
      return;
    }
    if (this.state.folderId !== 'all') {
      this.onExport({ scope: 'folder', folderId: this.state.folderId });
      return;
    }
    if (this.state.categoryId !== 'all') {
      this.onExport({ scope: 'category', categoryId: this.state.categoryId });
      return;
    }
    const allCount = this.notesRepo.listNotes().data.length;
    if (this.lastFilteredNotes.length > 0 && this.lastFilteredNotes.length < allCount) {
      this.onExport({ scope: 'visible', visibleNotes: this.lastFilteredNotes });
      return;
    }
    this.onExport({ scope: 'all' });
  }

  renderLibraryStats(allNotes, categories) {
    const sevenDaysAgo = Date.now() - 7 * 86400000;
    const recentCount = allNotes.filter((n) => new Date(n.updatedAt).getTime() >= sevenDaysAgo).length;
    const favCount = allNotes.filter((n) => n.isFavorite).length;

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };

    setVal('lib-stat-total', allNotes.length);
    setVal('lib-stat-favorites', favCount);
    setVal('lib-stat-categories', categories.length);
    setVal('lib-stat-recent', recentCount);
  }

  populateDynamicFilterSelects(allNotes, folders, categories) {
    const fillSelect = (id, items, defaultLabel, currentValue) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      sel.innerHTML = `<option value="all">${defaultLabel}</option>`;
      items.forEach(({ value, label }) => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = label;
        sel.appendChild(opt);
      });
      const exists = Array.from(sel.options).some((o) => o.value === currentValue);
      sel.value = exists ? currentValue : 'all';
      if (!exists) {
        if (id === 'lib-filter-folder') this.state.folderId = 'all';
        if (id === 'lib-filter-category') this.state.categoryId = 'all';
        if (id === 'lib-filter-tag') this.state.tag = 'all';
        if (id === 'lib-filter-speaker') this.state.speaker = 'all';
      }
    };

    fillSelect(
      'lib-filter-folder',
      [
        { value: 'unassigned', label: 'Sin carpeta' },
        ...folders.map((f) => ({ value: f.id, label: f.name }))
      ],
      'Todas las carpetas',
      this.state.folderId
    );

    fillSelect(
      'lib-filter-category',
      categories.map((c) => ({ value: c.id, label: c.name })),
      'Todas las categorías',
      this.state.categoryId
    );

    const uniqueTags = Array.from(new Set(allNotes.flatMap((n) => n.tags || []))).sort((a, b) => a.localeCompare(b, 'es'));
    fillSelect(
      'lib-filter-tag',
      uniqueTags.map((t) => ({ value: t, label: `#${t}` })),
      'Todas las etiquetas',
      this.state.tag
    );

    const uniqueSpeakers = Array.from(new Set(allNotes.map((n) => n.speaker?.trim()).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'es')
    );
    fillSelect(
      'lib-filter-speaker',
      uniqueSpeakers.map((s) => ({ value: s, label: s })),
      'Todos los predicadores',
      this.state.speaker
    );
  }

  syncControlsUI() {
    document.querySelectorAll('[data-lib-tab]').forEach((btn) => {
      const match = btn.getAttribute('data-lib-tab') === this.state.subView;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-selected', String(match));
    });

    const favToggle = document.getElementById('btn-notes-favorites-toggle');
    if (favToggle) {
      favToggle.classList.toggle('is-active', this.state.favoritesOnly);
      favToggle.setAttribute('aria-pressed', String(this.state.favoritesOnly));
    }

    document.querySelectorAll('[data-notes-layout]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-notes-layout') === this.state.layout);
    });

    const syncVal = (id, value) => {
      const el = document.getElementById(id);
      if (el && el.value !== value) el.value = value;
    };
    syncVal('notes-category-select', this.state.meetingType);
    syncVal('notes-date-select', this.state.date);
    syncVal('notes-sort-select', this.state.sort);

    // Mostrar gestor de categorías cuando la pestaña activa es "categories"
    document.getElementById('lib-categories-manager')?.classList.toggle('hidden', this.state.subView !== 'categories');
    document.getElementById('lib-folders-aside')?.classList.toggle('is-highlighted', this.state.subView === 'folders');
  }

  renderFoldersSidebar(allNotes, folders) {
    const listEl = document.getElementById('lib-folders-list');
    if (!listEl) return;

    const counts = new Map();
    let unassignedCount = 0;
    allNotes.forEach((n) => {
      if (n.folderId) {
        counts.set(n.folderId, (counts.get(n.folderId) || 0) + 1);
      } else {
        unassignedCount += 1;
      }
    });

    listEl.innerHTML = '';

    const addFolderRow = ({ id, name, count, color = null, editable = false, folderObj = null }) => {
      const row = document.createElement('div');
      row.className = `lib-folder-row ${this.state.folderId === id ? 'is-active' : ''}`;
      row.innerHTML = `
        <button type="button" class="lib-folder-select-btn">
          ${color ? `<span class="color-dot" style="background:${escapeHtml(color)};"></span>` : ICONS.folder(15)}
          <span class="lib-folder-name">${escapeHtml(name)}</span>
          <span class="nav-item-badge">${count}</span>
        </button>
        <div class="lib-folder-actions">
          ${id !== 'all' ? `<button type="button" class="btn-icon btn-folder-export" title="Exportar esta carpeta" aria-label="Exportar esta carpeta">${ICONS.download(14)}</button>` : ''}
          ${editable ? `
            <button type="button" class="btn-icon btn-folder-rename" title="Renombrar carpeta" aria-label="Renombrar carpeta">${ICONS.edit(14)}</button>
            <button type="button" class="btn-icon btn-folder-delete" title="Eliminar carpeta" aria-label="Eliminar carpeta">${ICONS.trash(14)}</button>
          ` : ''}
        </div>
      `;

      row.querySelector('.lib-folder-select-btn')?.addEventListener('click', () => {
        this.state.folderId = id;
        this.state.visibleLimit = PAGE_SIZE;
        this.render();
      });

      row.querySelector('.btn-folder-export')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onExport({ scope: 'folder', folderId: id });
      });

      if (editable && folderObj) {
        row.querySelector('.btn-folder-rename')?.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openFolderModal(folderObj);
        });
        row.querySelector('.btn-folder-delete')?.addEventListener('click', (e) => {
          e.stopPropagation();
          this.requestDeleteFolder(folderObj);
        });
      }

      listEl.appendChild(row);
    };

    addFolderRow({ id: 'all', name: 'Todas las carpetas', count: allNotes.length });
    addFolderRow({ id: 'unassigned', name: 'Sin carpeta', count: unassignedCount });

    folders.forEach((folder) => {
      addFolderRow({
        id: folder.id,
        name: folder.name,
        count: counts.get(folder.id) || 0,
        color: folder.color,
        editable: true,
        folderObj: folder
      });
    });
  }

  renderCategoriesManagerPanel(allNotes, categories) {
    const container = document.getElementById('lib-categories-grid');
    if (!container) return;

    const counts = new Map();
    allNotes.forEach((n) => {
      (n.categoryIds || []).forEach((cid) => {
        counts.set(cid, (counts.get(cid) || 0) + 1);
      });
    });

    container.innerHTML = '';
    if (categories.length === 0) {
      container.innerHTML = '<p class="bible-aux-empty">No hay categorías creadas todavía. Crea una para clasificar tus notas.</p>';
      return;
    }

    categories.forEach((cat) => {
      const card = document.createElement('div');
      card.className = `lib-category-pill-card ${this.state.categoryId === cat.id ? 'is-active' : ''}`;
      card.innerHTML = `
        <button type="button" class="lib-category-select">
          <span class="color-dot" style="background:${escapeHtml(cat.color)};"></span>
          <span>${escapeHtml(cat.name)}</span>
          <span class="nav-item-badge">${counts.get(cat.id) || 0}</span>
        </button>
        <button type="button" class="btn-icon btn-cat-export" title="Exportar categoría" aria-label="Exportar categoría">${ICONS.download(13)}</button>
        <button type="button" class="btn-icon btn-cat-edit" title="Editar categoría" aria-label="Editar categoría">${ICONS.edit(13)}</button>
        <button type="button" class="btn-icon btn-cat-delete" title="Eliminar categoría" aria-label="Eliminar categoría">${ICONS.trash(13)}</button>
      `;

      card.querySelector('.lib-category-select')?.addEventListener('click', () => {
        this.state.categoryId = this.state.categoryId === cat.id ? 'all' : cat.id;
        this.render();
      });
      card.querySelector('.btn-cat-export')?.addEventListener('click', () => this.onExport({ scope: 'category', categoryId: cat.id }));
      card.querySelector('.btn-cat-edit')?.addEventListener('click', () => this.openCategoryModal(cat));
      card.querySelector('.btn-cat-delete')?.addEventListener('click', () => this.requestDeleteCategory(cat));
      container.appendChild(card);
    });
  }

  renderActiveFiltersStrip(folders, categories) {
    const strip = document.getElementById('lib-active-filters-strip');
    const resetBtn = document.getElementById('btn-notes-reset-filters');
    const badgeEl = document.getElementById('notes-active-filters-badge');

    const activeItems = [];
    if (this.state.search) activeItems.push({ label: `Búsqueda: "${this.state.search}"`, clear: () => { this.state.search = ''; const i = document.getElementById('notes-search-input'); if (i) i.value = ''; } });
    if (this.state.favoritesOnly) activeItems.push({ label: 'Favoritas', clear: () => { this.state.favoritesOnly = false; if (this.state.subView === 'favorites') this.state.subView = 'all'; } });
    if (this.state.meetingType !== 'all') activeItems.push({ label: getMeetingTypeMeta(this.state.meetingType).shortLabel, clear: () => { this.state.meetingType = 'all'; } });
    if (this.state.folderId !== 'all') {
      const fName = this.state.folderId === 'unassigned' ? 'Sin carpeta' : (folders.find((f) => f.id === this.state.folderId)?.name || 'Carpeta');
      activeItems.push({ label: `Carpeta: ${fName}`, clear: () => { this.state.folderId = 'all'; } });
    }
    if (this.state.categoryId !== 'all') {
      const cName = categories.find((c) => c.id === this.state.categoryId)?.name || 'Categoría';
      activeItems.push({ label: `Categoría: ${cName}`, clear: () => { this.state.categoryId = 'all'; } });
    }
    if (this.state.tag !== 'all') activeItems.push({ label: `#${this.state.tag}`, clear: () => { this.state.tag = 'all'; } });
    if (this.state.speaker !== 'all') activeItems.push({ label: `Predicador: ${this.state.speaker}`, clear: () => { this.state.speaker = 'all'; } });
    if (this.state.reference) activeItems.push({ label: `Cita: ${this.state.reference}`, clear: () => { this.state.reference = ''; const i = document.getElementById('lib-filter-reference'); if (i) i.value = ''; } });
    if (this.state.date !== 'all') activeItems.push({ label: `Fecha: ${this.state.date}`, clear: () => { this.state.date = 'all'; } });

    resetBtn?.classList.toggle('hidden', activeItems.length === 0);
    if (badgeEl) {
      badgeEl.textContent = activeItems.length > 0 ? `${activeItems.length} filtro(s) activo(s)` : 'Sin filtros activos';
      badgeEl.classList.toggle('badge-primary', activeItems.length > 0);
    }

    if (!strip) return;
    strip.innerHTML = '';
    strip.classList.toggle('hidden', activeItems.length === 0);

    activeItems.forEach((item) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip is-active';
      chip.innerHTML = `<span>${escapeHtml(item.label)}</span> ${ICONS.x(12)}`;
      chip.addEventListener('click', () => {
        item.clear();
        this.render();
      });
      strip.appendChild(chip);
    });
  }

  renderNotesResults(allNotes, folders, categories) {
    const container = document.getElementById('notes-library-container');
    const summaryEl = document.getElementById('notes-filter-summary');
    if (!container) return;

    const filtered = this.getFilteredNotes(allNotes);
    this.lastFilteredNotes = filtered;
    if (summaryEl) {
      summaryEl.textContent = `Mostrando ${Math.min(filtered.length, this.state.visibleLimit)} de ${filtered.length} nota(s)`;
    }

    container.innerHTML = '';
    if (filtered.length === 0) {
      const empty = this.buildContextualEmptyState(allNotes.length === 0);
      container.appendChild(empty);
      return;
    }

    const foldersMap = new Map(folders.map((f) => [f.id, f]));
    const categoriesMap = new Map(categories.map((c) => [c.id, c]));

    const grid = document.createElement('div');
    grid.className = `notes-grid ${this.state.layout === 'list' ? 'is-list-mode' : ''}`;

    const visibleNotes = filtered.slice(0, this.state.visibleLimit);
    visibleNotes.forEach((note) => {
      grid.appendChild(
        createNoteCardElement(note, {
          foldersMap,
          categoriesMap,
          showClassification: true,
          selectable: this.selectionMode,
          isSelected: this.selectedNoteIds.has(note.id),
          onSelectToggle: (id, checked) => {
            if (checked) this.selectedNoteIds.add(id);
            else this.selectedNoteIds.delete(id);
            this.syncSelectionBarUI();
            this.renderNotesResults(allNotes, folders, categories);
          },
          onOpen: (id) => this.onOpenNote(id),
          onToggleFavorite: (id) => this.onToggleFavorite(id),
          onMoveFolder: (targetNote) => this.openClassifyModal(targetNote, 'folder'),
          onEditClassification: (targetNote) => this.openClassifyModal(targetNote, 'all'),
          onExport: (targetNote) => this.onExport({ scope: 'single', noteId: targetNote.id }),
          onDuplicate: (targetNote) => {
            const res = this.notesRepo.duplicateNote(targetNote.id);
            if (res.ok && res.data) {
              this.toast.show(`Nota duplicada: ${res.data.title}`);
            } else {
              this.toast.show(res.error || 'No se pudo duplicar la nota', 'accent');
            }
          },
          onDelete: (targetNote) => {
            const label = targetNote.title?.trim() || 'Nota sin título';
            this.modals.confirm({
              title: 'Eliminar nota',
              subtitle: 'Confirmación requerida',
              message: `¿Deseas eliminar definitivamente «${label}»?`,
              confirmLabel: 'Eliminar',
              onConfirm: () => {
                const res = this.notesRepo.deleteNote(targetNote.id);
                if (res.ok) {
                  this.onAfterDeleteNote(targetNote.id);
                  this.toast.show('Nota eliminada');
                } else {
                  this.toast.show(res.error || 'No se pudo eliminar', 'accent');
                }
              }
            });
          }
        })
      );
    });

    container.appendChild(grid);

    if (filtered.length > this.state.visibleLimit) {
      const moreWrap = document.createElement('div');
      moreWrap.style.cssText = 'display:flex;justify-content:center;margin-top:var(--space-4);';
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'btn btn-secondary';
      moreBtn.textContent = `Mostrar más (${filtered.length - this.state.visibleLimit} restantes)`;
      moreBtn.addEventListener('click', () => {
        this.state.visibleLimit += PAGE_SIZE;
        this.renderNotesResults(allNotes, folders, categories);
      });
      moreWrap.appendChild(moreBtn);
      container.appendChild(moreWrap);
    }
  }

  buildContextualEmptyState(libraryCompletelyEmpty) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';

    let title = 'Sin resultados para los filtros actuales';
    let desc = 'Prueba cambiando los términos de búsqueda o limpiando los filtros activos.';
    let ctaText = 'Limpiar filtros';
    let ctaAction = () => this.resetFilters();

    if (libraryCompletelyEmpty) {
      title = 'Tu biblioteca está lista para empezar';
      desc = 'Aún no tienes apuntes guardados en este dispositivo. Crea tu primera nota para organizarla por carpetas, categorías y etiquetas.';
      ctaText = 'Crear primera nota';
      ctaAction = () => this.onCreateNote('fin_semana');
    } else if (this.state.folderId !== 'all' && !this.state.search) {
      title = 'Esta carpeta aún no tiene notas';
      desc = 'Puedes crear una nota nueva o mover cualquier nota existente a esta carpeta desde su menú de opciones.';
      ctaText = 'Crear nota nueva';
      ctaAction = () => this.onCreateNote('fin_semana');
    } else if (this.state.categoryId !== 'all' && !this.state.search) {
      title = 'No hay notas en esta categoría';
      desc = 'Asigna esta categoría desde «Editar clasificación» en cualquier tarjeta de nota.';
    } else if (this.state.favoritesOnly && !this.state.search) {
      title = 'Aún no tienes notas favoritas';
      desc = 'Toca la estrella en cualquier nota para acceder a ella rápidamente desde aquí.';
    }

    empty.innerHTML = `
      <div class="empty-state-icon">${ICONS.notesList(24)}</div>
      <h3 class="empty-state-title">${escapeHtml(title)}</h3>
      <p class="empty-state-desc">${escapeHtml(desc)}</p>
      <button type="button" class="btn btn-primary" id="btn-library-empty-cta">${escapeHtml(ctaText)}</button>
    `;
    empty.querySelector('#btn-library-empty-cta')?.addEventListener('click', ctaAction);
    return empty;
  }
}
