/**
 * Servicio coordinador de exportación PDF y Excel (TeoNotas 2.0 — Fase 9).
 * Orquesta validación, generación 100% local/offline y entrega en Web o Capacitor Android.
 */

import { PlatformBridge } from '../core/platform.js';
import {
  buildDefaultFilename,
  resolveExportSelection,
  sanitizeFullFilename,
  validateExportPayload
} from './export-helpers.js';
import { generateNotesPdf } from './pdf-generator.js';
import { generateNotesXlsx } from './xlsx-generator.js';

export class ExportService {
  constructor({ notesRepo, collectionsRepo }) {
    this.notesRepo = notesRepo;
    this.collectionsRepo = collectionsRepo;
  }

  getPreview({ scope, noteId, selectedIds, visibleNotes, folderId, categoryId, format = 'pdf' }) {
    const selection = resolveExportSelection({
      scope,
      noteId,
      selectedIds,
      visibleNotes,
      folderId,
      categoryId,
      notesRepo: this.notesRepo,
      collectionsRepo: this.collectionsRepo
    });

    const suggestedFilename = buildDefaultFilename({
      scope,
      scopeLabel: selection.scopeLabel,
      format,
      notes: selection.notes
    });

    return {
      ...selection,
      count: selection.notes.length,
      suggestedFilename
    };
  }

  generateDocument({
    scope = 'all',
    noteId = null,
    selectedIds = [],
    visibleNotes = [],
    folderId = null,
    categoryId = null,
    format = 'pdf',
    includeCover = true,
    includeTaxonomy = true,
    detailMode = 'full',
    customFilename = ''
  } = {}) {
    const selection = resolveExportSelection({
      scope,
      noteId,
      selectedIds,
      visibleNotes,
      folderId,
      categoryId,
      notesRepo: this.notesRepo,
      collectionsRepo: this.collectionsRepo
    });

    const validation = validateExportPayload({ notes: selection.notes, format });
    if (!validation.ok) {
      return { ok: false, error: validation.error, result: null };
    }

    const filename = customFilename?.trim()
      ? sanitizeFullFilename(customFilename, format)
      : buildDefaultFilename({
          scope,
          scopeLabel: selection.scopeLabel,
          format,
          notes: selection.notes
        });

    try {
      const result = format === 'xlsx'
        ? generateNotesXlsx({
            notes: selection.notes,
            foldersMap: selection.foldersMap,
            categoriesMap: selection.categoriesMap,
            includeTaxonomy,
            detailMode,
            filename
          })
        : generateNotesPdf({
            notes: selection.notes,
            foldersMap: selection.foldersMap,
            categoriesMap: selection.categoriesMap,
            includeCover,
            includeTaxonomy,
            detailMode,
            scopeTitle: selection.scopeTitle,
            filename
          });

      return { ok: true, error: null, result };
    } catch (err) {
      return {
        ok: false,
        error: `No se pudo generar el documento (${err?.message || 'error interno de formato'}).`,
        result: null
      };
    }
  }

  async exportAndDeliver(options = {}) {
    const gen = this.generateDocument(options);
    if (!gen.ok || !gen.result) {
      return { ok: false, canceled: false, error: gen.error, result: null };
    }

    const delivery = await PlatformBridge.saveAndShareFile({
      bytes: gen.result.bytes,
      blob: gen.result.blob,
      filename: gen.result.filename,
      mimeType: gen.result.mimeType,
      shareTitle: `Exportar: ${gen.result.filename}`,
      shareText: `TeoNotas 2.0 · ${gen.result.noteCount} nota(s)`
    });

    return {
      ok: delivery.ok,
      canceled: Boolean(delivery.canceled),
      mode: delivery.mode,
      path: delivery.path || null,
      error: delivery.error || null,
      result: gen.result
    };
  }
}
