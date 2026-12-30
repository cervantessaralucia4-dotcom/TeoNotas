/**
 * Controlador completo del Editor de Notas en 4 Secciones (Fase 4).
 * Gestiona creación, edición, duplicado, eliminación, guardado automático con debounce,
 * guardado manual, estado visual y sanitización segura.
 */

import { getMeetingTypeMeta } from '../core/meeting-types.js';
import { getLocalDateInputValue, sanitizeRichHtml } from '../core/sanitize.js';
import { PlatformBridge } from '../core/platform.js';
import { ICONS } from '../ui/icons.js';
import { EditorFormattingController } from './formatting.js';
import { BibleReferenceHighlighter, stripBibleReferenceMarkup } from './reference-highlighter.js';

export class NoteEditorController {
  constructor({
    notesRepo,
    themeController,
    toast,
    modals,
    saveIndicator,
    onRequestExit,
    onNavigateBible,
    onSelectReference,
    onExportNote,
    debounceMs = 600
  }) {
    this.notesRepo = notesRepo;
    this.themeController = themeController;
    this.toast = toast;
    this.modals = modals;
    this.saveIndicator = saveIndicator;
    this.onRequestExit = onRequestExit || (() => {});
    this.onNavigateBible = onNavigateBible || (() => {});
    this.onSelectReference = onSelectReference || (() => {});
    this.onExportNote = onExportNote || (() => {});
    this.debounceMs = debounceMs;

    this.activeNoteId = null;
    this.loadedUpdatedAt = null;
    this.lastSavedFingerprint = null;
    this.isFavoriteDraft = false;
    this.hasPendingChanges = false;
    this.saveTimer = null;
    this.isBound = false;

    this.writingArea = null;
    this.formatting = null;
    this.highlighter = null;
  }

  init() {
    if (this.isBound) return;
    this.isBound = true;

    this.writingArea = document.getElementById('editor-writing-area');
    this.highlighter = new BibleReferenceHighlighter({
      writingArea: this.writingArea,
      baseRefInput: document.getElementById('editor-base-ref'),
      baseRefStatusEl: document.getElementById('editor-base-ref-status'),
      baseRefStrip: document.getElementById('editor-base-ref-strip'),
      summaryInput: document.getElementById('editor-summary-input'),
      summaryStrip: document.getElementById('editor-summary-refs-strip'),
      applicationInput: document.getElementById('editor-application-input'),
      applicationStrip: document.getElementById('editor-application-refs-strip'),
      onSelectReference: (refData) => this.onSelectReference(refData)
    });
    this.highlighter.init();

    this.formatting = new EditorFormattingController(this.writingArea, {
      onContentChange: () => this.scheduleAutoSave(),
      onHistoryRestored: () => this.highlighter?.refreshWritingArea()
    });
    this.formatting.init();

    const dateInput = document.getElementById('editor-date-input');
    if (dateInput && !dateInput.value) {
      dateInput.value = getLocalDateInputValue();
    }

    document.getElementById('editor-meeting-type')?.addEventListener('change', (e) => {
      this.updateTypeBadge(e.target.value);
      this.scheduleAutoSave();
    });

    [
      'editor-title-input',
      'editor-date-input',
      'editor-speaker-input',
      'editor-location-input',
      'editor-base-ref',
      'editor-base-text',
      'editor-summary-input',
      'editor-application-input'
    ].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', () => this.scheduleAutoSave());
    });

    this.writingArea?.addEventListener('input', () => this.scheduleAutoSave());

    document.getElementById('btn-editor-favorite')?.addEventListener('click', () => {
      this.toggleFavorite();
    });

    document.getElementById('btn-editor-save')?.addEventListener('click', () => {
      const saved = this.saveNow();
      if (saved) {
        this.toast.show('Nota guardada');
      }
    });

    document.getElementById('btn-editor-back')?.addEventListener('click', () => {
      this.flush();
      this.onRequestExit();
    });

    document.getElementById('btn-editor-open-bible')?.addEventListener('click', () => {
      this.flush();
      this.onNavigateBible();
    });

    document.getElementById('btn-editor-duplicate-action')?.addEventListener('click', () => {
      this.duplicateCurrentNote();
    });

    document.getElementById('btn-editor-focus-action')?.addEventListener('click', () => {
      const enabled = this.themeController.toggleFocusMode();
      this.toast.show(enabled ? 'Modo enfoque activado' : 'Modo enfoque desactivado');
    });

    document.getElementById('btn-editor-print-action')?.addEventListener('click', () => {
      this.flush();
      const res = PlatformBridge.printDocument();
      if (!res.supported && res.reason) {
        this.toast.show(res.reason, 'accent');
      }
    });

    document.getElementById('btn-editor-export-action')?.addEventListener('click', () => {
      const saved = this.flush() || (this.activeNoteId ? this.notesRepo.getById(this.activeNoteId) : this.saveNow());
      if (!saved?.id) {
        this.toast.show('Escribe contenido antes de exportar esta nota', 'accent');
        return;
      }
      this.onExportNote(saved.id);
    });

    document.getElementById('btn-editor-clear-action')?.addEventListener('click', () => {
      this.modals.confirm({
        title: 'Limpiar campos de la nota',
        subtitle: 'Confirmación requerida',
        message: '¿Deseas vaciar el contenido actual de los campos de esta nota?',
        confirmLabel: 'Limpiar campos',
        onConfirm: () => this.clearFields(true)
      });
    });

    document.getElementById('btn-editor-delete-action')?.addEventListener('click', () => {
      this.requestDeleteCurrentNote();
    });

    this.notesRepo.eventBus?.on('notes:save-error', ({ noteId }) => {
      if (noteId && noteId === this.activeNoteId) {
        this.hasPendingChanges = true;
        this.saveIndicator.setState('error', 'Pendiente de reintento');
        this.toast.show('No se pudo guardar en el dispositivo. Tus cambios siguen intactos en pantalla.', 'accent');
      }
    });
  }

  computePayloadFingerprint(payload) {
    return JSON.stringify({
      id: payload.id || '',
      title: payload.title || '',
      meetingType: payload.meetingType || 'fin_semana',
      meetingDate: payload.meetingDate || '',
      speaker: payload.speaker || '',
      location: payload.location || '',
      mainRef: payload.mainBibleText?.ref || '',
      mainText: payload.mainBibleText?.text || '',
      content: payload.content || '',
      summary: payload.summary || '',
      personalApplication: payload.personalApplication || '',
      references: payload.references || [],
      isFavorite: Boolean(payload.isFavorite)
    });
  }

  createNewNote(meetingType = 'fin_semana') {
    this.flush();
    const res = this.notesRepo.createEmptyNote(meetingType);
    if (!res.ok || !res.data) {
      this.saveIndicator.setState('error', 'Error al guardar');
      this.toast.show(res.error || 'No se pudo crear la nota', 'accent');
      return null;
    }

    this.loadNote(res.data);
    this.saveIndicator.setState('saved', 'Guardado');
    return res.data;
  }

  loadNote(note) {
    if (!note) return;
    clearTimeout(this.saveTimer);
    this.activeNoteId = note.id;
    this.loadedUpdatedAt = note.updatedAt || null;
    this.hasPendingChanges = false;

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val ?? '';
    };

    setVal('editor-title-input', note.title);
    setVal('editor-meeting-type', note.meetingType || 'fin_semana');
    setVal('editor-date-input', note.meetingDate || getLocalDateInputValue());
    setVal('editor-speaker-input', note.speaker);
    setVal('editor-location-input', note.location);
    setVal('editor-base-ref', note.mainBibleText?.ref || '');
    setVal('editor-base-text', note.mainBibleText?.text || '');
    setVal('editor-summary-input', note.summary);
    setVal('editor-application-input', note.personalApplication);

    const safeHtml = sanitizeRichHtml(note.content || '');
    if (this.writingArea) {
      this.writingArea.innerHTML = safeHtml;
    }
    this.formatting?.resetHistory(safeHtml);
    this.highlighter?.refreshAll();

    this.updateTypeBadge(note.meetingType || 'fin_semana');
    this.syncFavoriteButton(Boolean(note.isFavorite));
    this.lastSavedFingerprint = this.computePayloadFingerprint(this.collectPayload());
    this.saveIndicator.setState('saved', 'Guardado');
  }

  collectPayload() {
    const existing = this.activeNoteId ? this.notesRepo.getById(this.activeNoteId) : null;
    const getVal = (id) => document.getElementById(id)?.value || '';
    const rawHtml = this.writingArea ? stripBibleReferenceMarkup(this.writingArea.innerHTML) : '';
    const baseRef = getVal('editor-base-ref').trim();

    const detectedRefs = this.highlighter
      ? this.highlighter.getAllDetectedCanonicalRefs()
      : (baseRef ? [baseRef] : []);

    return {
      ...(existing || {}),
      id: this.activeNoteId || undefined,
      _loadedUpdatedAt: this.loadedUpdatedAt,
      title: getVal('editor-title-input').trim(),
      meetingType: getVal('editor-meeting-type') || 'fin_semana',
      meetingDate: getVal('editor-date-input') || getLocalDateInputValue(),
      speaker: getVal('editor-speaker-input').trim(),
      location: getVal('editor-location-input').trim(),
      mainBibleText: {
        ref: baseRef,
        text: getVal('editor-base-text').trim()
      },
      content: sanitizeRichHtml(rawHtml),
      summary: getVal('editor-summary-input').trim(),
      personalApplication: getVal('editor-application-input').trim(),
      references: detectedRefs,
      isFavorite: existing ? Boolean(existing.isFavorite) : this.isFavoriteDraft,
      createdAt: existing?.createdAt || new Date().toISOString()
    };
  }

  scheduleAutoSave() {
    this.hasPendingChanges = true;
    this.saveIndicator.setState('pending', 'Cambios pendientes');

    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveNow();
    }, this.debounceMs);
  }

  saveNow() {
    clearTimeout(this.saveTimer);
    if (!this.activeNoteId && !this.hasPendingChanges) return null;

    const payload = this.collectPayload();
    const nextFingerprint = this.computePayloadFingerprint(payload);
    if (this.activeNoteId && nextFingerprint === this.lastSavedFingerprint && !this.hasPendingChanges) {
      this.saveIndicator.setState('saved', 'Guardado');
      return this.notesRepo.getById(this.activeNoteId);
    }

    this.saveIndicator.setState('saving', 'Guardando...');
    const res = this.notesRepo.saveNote(payload);

    if (!res.ok || !res.data) {
      this.hasPendingChanges = true;
      this.saveIndicator.setState('error', 'Error al guardar');
      this.toast.show(res.error || 'Error al guardar la nota en el dispositivo. Tus cambios siguen intactos.', 'accent');
      return null;
    }

    this.activeNoteId = res.data.id;
    this.loadedUpdatedAt = res.data.updatedAt;
    this.lastSavedFingerprint = nextFingerprint;
    this.hasPendingChanges = false;
    this.saveIndicator.setState('saved', 'Guardado');
    return res.data;
  }

  flush() {
    clearTimeout(this.saveTimer);
    if (this.hasPendingChanges) {
      return this.saveNow();
    }
    return null;
  }

  toggleFavorite() {
    if (!this.activeNoteId) {
      this.isFavoriteDraft = !this.isFavoriteDraft;
      this.syncFavoriteButton(this.isFavoriteDraft);
      this.scheduleAutoSave();
      return;
    }
    this.flush();
    const res = this.notesRepo.toggleFavorite(this.activeNoteId);
    if (!res.ok || !res.data) {
      this.toast.show(res.error || 'No se pudo actualizar favoritos', 'accent');
      return;
    }
    this.syncFavoriteButton(res.data.isFavorite);
    this.toast.show(res.data.isFavorite ? 'Añadida a favoritas' : 'Quitada de favoritas');
  }

  duplicateCurrentNote() {
    this.flush();
    if (!this.activeNoteId) {
      const created = this.saveNow();
      if (!created) return null;
    }

    const res = this.notesRepo.duplicateNote(this.activeNoteId);
    if (!res.ok || !res.data) {
      this.toast.show(res.error || 'No se pudo duplicar la nota', 'accent');
      return null;
    }

    this.loadNote(res.data);
    this.toast.show(`Copia creada: ${res.data.title}`);
    return res.data;
  }

  requestDeleteCurrentNote() {
    if (!this.activeNoteId) return;
    const note = this.notesRepo.getById(this.activeNoteId);
    const label = note?.title?.trim() || 'Nota sin título';

    this.modals.confirm({
      title: 'Eliminar nota',
      subtitle: 'Esta acción no se puede deshacer',
      message: `¿Seguro que deseas eliminar permanentemente «${label}» de tu dispositivo?`,
      confirmLabel: 'Eliminar',
      onConfirm: () => {
        const res = this.notesRepo.deleteNote(this.activeNoteId);
        if (res.ok) {
          this.activeNoteId = null;
          this.hasPendingChanges = false;
          this.clearFields(false);
          this.toast.show('Nota eliminada');
          this.onRequestExit();
        } else {
          this.toast.show(res.error || 'No se pudo eliminar la nota', 'accent');
        }
      }
    });
  }

  clearFields(persist = true) {
    [
      'editor-title-input',
      'editor-speaker-input',
      'editor-location-input',
      'editor-base-ref',
      'editor-base-text',
      'editor-summary-input',
      'editor-application-input'
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });

    if (this.writingArea) {
      this.writingArea.innerHTML = '';
    }
    this.formatting?.resetHistory('');
    this.highlighter?.refreshAll();

    if (persist && this.activeNoteId) {
      this.hasPendingChanges = true;
      this.saveNow();
      this.toast.show('Campos limpiados');
    } else {
      this.saveIndicator.setState('idle', 'Listo');
    }
  }

  syncFavoriteButton(isFav) {
    this.isFavoriteDraft = Boolean(isFav);
    const favBtn = document.getElementById('btn-editor-favorite');
    if (!favBtn) return;
    favBtn.setAttribute('aria-pressed', String(this.isFavoriteDraft));
    favBtn.classList.toggle('is-active', this.isFavoriteDraft);
    favBtn.innerHTML = this.isFavoriteDraft ? ICONS.starFilled(18) : ICONS.star(18);
  }

  updateTypeBadge(type) {
    const badge = document.getElementById('editor-type-badge');
    if (badge) {
      badge.textContent = getMeetingTypeMeta(type).shortLabel;
    }
  }
}
