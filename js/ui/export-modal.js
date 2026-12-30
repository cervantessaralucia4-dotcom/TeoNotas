/**
 * Controlador del modal unificado de exportación PDF y Excel (TeoNotas 2.0 — Fase 9).
 */

import { escapeHtml } from '../core/sanitize.js';

export class ExportModalController {
  constructor({ exportService, notesRepo, collectionsRepo, modals, toast }) {
    this.exportService = exportService;
    this.notesRepo = notesRepo;
    this.collectionsRepo = collectionsRepo;
    this.modals = modals;
    this.toast = toast;

    this.context = {
      scope: 'all',
      noteId: null,
      selectedIds: [],
      visibleNotes: [],
      folderId: null,
      categoryId: null,
      format: 'pdf'
    };
    this.filenameManuallyEdited = false;
    this.isBound = false;
  }

  init() {
    if (this.isBound) return;
    this.isBound = true;

    document.getElementById('export-scope-select')?.addEventListener('change', (e) => {
      this.context.scope = e.target.value;
      this.filenameManuallyEdited = false;
      this.syncDynamicPickers();
      this.refreshPreview();
    });

    document.getElementById('export-folder-select')?.addEventListener('change', (e) => {
      this.context.folderId = e.target.value;
      this.filenameManuallyEdited = false;
      this.refreshPreview();
    });

    document.getElementById('export-category-select')?.addEventListener('change', (e) => {
      this.context.categoryId = e.target.value;
      this.filenameManuallyEdited = false;
      this.refreshPreview();
    });

    document.querySelectorAll('input[name="export-format"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        if (!e.target.checked) return;
        this.context.format = e.target.value;
        this.filenameManuallyEdited = false;
        this.syncPdfOnlyOptions();
        this.refreshPreview();
      });
    });

    document.getElementById('export-filename-input')?.addEventListener('input', () => {
      this.filenameManuallyEdited = true;
    });

    document.getElementById('form-export-notes')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.handleSubmit();
    });
  }

  open({
    scope = 'all',
    noteId = null,
    selectedIds = [],
    visibleNotes = [],
    folderId = null,
    categoryId = null,
    format = 'pdf'
  } = {}) {
    this.init();

    this.context = {
      scope,
      noteId,
      selectedIds: [...selectedIds],
      visibleNotes: [...visibleNotes],
      folderId,
      categoryId,
      format
    };
    this.filenameManuallyEdited = false;

    this.populateDynamicSelects();

    const scopeSel = document.getElementById('export-scope-select');
    if (scopeSel) {
      const optSingle = scopeSel.querySelector('option[value="single"]');
      const optSelected = scopeSel.querySelector('option[value="selected"]');
      const optVisible = scopeSel.querySelector('option[value="visible"]');

      if (optSingle) optSingle.hidden = !noteId;
      if (optSelected) {
        optSelected.hidden = selectedIds.length === 0;
        optSelected.textContent = `Notas seleccionadas (${selectedIds.length})`;
      }
      if (optVisible) {
        optVisible.hidden = visibleNotes.length === 0;
        optVisible.textContent = `Notas visibles actuales (${visibleNotes.length})`;
      }

      scopeSel.value = scope;
    }

    document.querySelectorAll('input[name="export-format"]').forEach((radio) => {
      radio.checked = radio.value === format;
    });

    this.syncDynamicPickers();
    this.syncPdfOnlyOptions();
    this.refreshPreview();
    this.modals.open('modal-export');
  }

  populateDynamicSelects() {
    const folders = this.collectionsRepo.listFolders();
    const categories = this.collectionsRepo.listCategories();

    const folderSel = document.getElementById('export-folder-select');
    if (folderSel) {
      folderSel.innerHTML = '<option value="unassigned">Sin carpeta</option>';
      folders.forEach((f) => {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = f.name;
        folderSel.appendChild(opt);
      });
      if (this.context.folderId && Array.from(folderSel.options).some((o) => o.value === this.context.folderId)) {
        folderSel.value = this.context.folderId;
      } else if (folders.length > 0 && !this.context.folderId) {
        this.context.folderId = folders[0].id;
        folderSel.value = folders[0].id;
      }
    }

    const catSel = document.getElementById('export-category-select');
    if (catSel) {
      catSel.innerHTML = '';
      if (categories.length === 0) {
        catSel.innerHTML = '<option value="">No hay categorías</option>';
      } else {
        categories.forEach((c) => {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = c.name;
          catSel.appendChild(opt);
        });
        if (this.context.categoryId && Array.from(catSel.options).some((o) => o.value === this.context.categoryId)) {
          catSel.value = this.context.categoryId;
        } else {
          this.context.categoryId = categories[0].id;
          catSel.value = categories[0].id;
        }
      }
    }
  }

  syncDynamicPickers() {
    document.getElementById('export-folder-picker-group')?.classList.toggle('hidden', this.context.scope !== 'folder');
    document.getElementById('export-category-picker-group')?.classList.toggle('hidden', this.context.scope !== 'category');
  }

  syncPdfOnlyOptions() {
    document.getElementById('export-pdf-cover-row')?.classList.toggle('hidden', this.context.format !== 'pdf');
  }

  refreshPreview() {
    const preview = this.exportService.getPreview({
      scope: this.context.scope,
      noteId: this.context.noteId,
      selectedIds: this.context.selectedIds,
      visibleNotes: this.context.visibleNotes,
      folderId: document.getElementById('export-folder-select')?.value ?? this.context.folderId,
      categoryId: document.getElementById('export-category-select')?.value ?? this.context.categoryId,
      format: this.context.format
    });

    const countEl = document.getElementById('export-count-summary');
    const errEl = document.getElementById('export-error-banner');
    const submitBtn = document.getElementById('btn-export-submit');
    const filenameInput = document.getElementById('export-filename-input');

    if (countEl) {
      countEl.innerHTML = `Se exportarán <strong>${escapeHtml(String(preview.count))}</strong> nota(s) · Alcance: ${escapeHtml(preview.scopeTitle)}`;
    }

    if (filenameInput && !this.filenameManuallyEdited) {
      filenameInput.value = preview.suggestedFilename;
    }

    if (errEl) {
      if (preview.count === 0) {
        errEl.textContent = 'No hay notas disponibles en este alcance. Elige otro filtro o crea una nota primero.';
        errEl.classList.remove('hidden');
      } else {
        errEl.classList.add('hidden');
      }
    }

    if (submitBtn) {
      submitBtn.disabled = preview.count === 0;
    }
  }

  async handleSubmit() {
    const submitBtn = document.getElementById('btn-export-submit');
    const errEl = document.getElementById('export-error-banner');
    const includeCover = Boolean(document.getElementById('export-opt-cover')?.checked);
    const includeTaxonomy = Boolean(document.getElementById('export-opt-taxonomy')?.checked);
    const detailMode = document.getElementById('export-opt-detail')?.value || 'full';
    const customFilename = document.getElementById('export-filename-input')?.value || '';

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.dataset.prevText = submitBtn.textContent;
      submitBtn.textContent = 'Generando...';
    }
    errEl?.classList.add('hidden');

    try {
      const outcome = await this.exportService.exportAndDeliver({
        scope: this.context.scope,
        noteId: this.context.noteId,
        selectedIds: this.context.selectedIds,
        visibleNotes: this.context.visibleNotes,
        folderId: document.getElementById('export-folder-select')?.value ?? this.context.folderId,
        categoryId: document.getElementById('export-category-select')?.value ?? this.context.categoryId,
        format: this.context.format,
        includeCover,
        includeTaxonomy,
        detailMode,
        customFilename
      });

      if (!outcome.ok) {
        if (errEl) {
          errEl.textContent = outcome.error || 'No se pudo completar la exportación.';
          errEl.classList.remove('hidden');
        }
        this.toast.show(outcome.error || 'No se pudo completar la exportación', 'accent');
        return;
      }

      this.modals.close('modal-export');
      if (outcome.canceled) {
        this.toast.show(`Archivo guardado en Documentos/TeoNotas/${outcome.result.filename}`);
      } else if (outcome.mode === 'capacitor-filesystem' || outcome.mode === 'capacitor-saved-only') {
        this.toast.show(`Documento listo en ${outcome.path || outcome.result.filename}`);
      } else {
        this.toast.show(`Descarga completada: ${outcome.result.filename}`);
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = submitBtn.dataset.prevText || 'Exportar archivo';
      }
    }
  }
}
