/**
 * Motor de formato enriquecido, historial Deshacer/Rehacer, preservación de selección
 * y sanitización segura para el área de desarrollo de TeoNotas 2.0.
 */

import { sanitizeRichHtml } from '../core/sanitize.js';
import { stripBibleReferenceMarkup } from './reference-highlighter.js';

export class HistoryStack {
  constructor(maxEntries = 80) {
    this.maxEntries = maxEntries;
    this.entries = [''];
    this.index = 0;
  }

  reset(initialHtml = '') {
    this.entries = [String(initialHtml || '')];
    this.index = 0;
  }

  push(html) {
    const value = String(html || '');
    if (this.entries[this.index] === value) return false;
    this.entries = this.entries.slice(0, this.index + 1);
    this.entries.push(value);
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    } else {
      this.index += 1;
    }
    this.index = this.entries.length - 1;
    return true;
  }

  canUndo() {
    return this.index > 0;
  }

  canRedo() {
    return this.index < this.entries.length - 1;
  }

  undo() {
    if (!this.canUndo()) return null;
    this.index -= 1;
    return this.entries[this.index];
  }

  redo() {
    if (!this.canRedo()) return null;
    this.index += 1;
    return this.entries[this.index];
  }
}

export class EditorFormattingController {
  constructor(writingArea, { onContentChange, onHistoryRestored } = {}) {
    this.writingArea = writingArea;
    this.onContentChange = onContentChange || (() => {});
    this.onHistoryRestored = onHistoryRestored || (() => {});
    this.history = new HistoryStack();
    this.savedRange = null;
    this.snapshotTimer = null;
    this.isRestoringHistory = false;
  }

  init() {
    if (!this.writingArea) return;

    // Guardar y sincronizar selección sin duplicar listeners
    this.writingArea.addEventListener('mouseup', () => this.saveSelection());
    this.writingArea.addEventListener('keyup', () => this.saveSelection());
    this.writingArea.addEventListener('touchend', () => this.saveSelection(), { passive: true });

    document.addEventListener('selectionchange', () => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (this.writingArea.contains(range.commonAncestorContainer)) {
        this.savedRange = range.cloneRange();
        this.updateToolbarStates();
      }
    });

    // Pegado seguro: limpia scripts y atributos peligrosos conservando texto y estructura básica
    this.writingArea.addEventListener('paste', (e) => {
      const clipboard = e.clipboardData;
      if (!clipboard) return;
      e.preventDefault();
      const html = clipboard.getData('text/html');
      const plain = clipboard.getData('text/plain');
      const cleanHtml = html
        ? sanitizeRichHtml(html)
        : plain
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/\r?\n/g, '<br>');

      this.writingArea.focus();
      this.restoreSelection();
      this.insertCleanHtmlAtCursor(cleanHtml);
      this.commitHistoryNow();
      this.onContentChange();
    });

    // Atajos de teclado Undo / Redo / B / I / U
    this.writingArea.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          this.undo();
        } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault();
          this.redo();
        }
      }
    });

    this.writingArea.addEventListener('input', () => {
      if (this.isRestoringHistory) return;
      clearTimeout(this.snapshotTimer);
      this.snapshotTimer = setTimeout(() => this.commitHistoryNow(), 350);
      this.updateHistoryButtons();
    });

    // Botones de barra de formato (manteniendo foco y selección en táctil y escritorio)
    document.querySelectorAll('[data-editor-cmd]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('pointerdown', (e) => e.preventDefault());
      btn.addEventListener('touchstart', () => this.saveSelection(), { passive: true });
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const cmd = btn.getAttribute('data-editor-cmd');
        if (!cmd) return;
        if (cmd === 'undo') {
          this.undo();
        } else if (cmd === 'redo') {
          this.redo();
        } else {
          this.execFormat(cmd);
        }
      });
    });

    document.querySelectorAll('[data-editor-block]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('pointerdown', (e) => e.preventDefault());
      btn.addEventListener('touchstart', () => this.saveSelection(), { passive: true });
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const tag = btn.getAttribute('data-editor-block');
        if (tag) this.execFormat('formatBlock', tag);
      });
    });

    this.updateHistoryButtons();
  }

  resetHistory(html = '') {
    clearTimeout(this.snapshotTimer);
    this.savedRange = null;
    this.history.reset(sanitizeRichHtml(html));
    this.updateHistoryButtons();
    this.updateToolbarStates();
  }

  commitHistoryNow() {
    clearTimeout(this.snapshotTimer);
    if (!this.writingArea) return;
    this.history.push(stripBibleReferenceMarkup(this.writingArea.innerHTML));
    this.updateHistoryButtons();
  }

  saveSelection() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !this.writingArea) return;
    const range = sel.getRangeAt(0);
    if (this.writingArea.contains(range.commonAncestorContainer)) {
      this.savedRange = range.cloneRange();
    }
  }

  restoreSelection() {
    if (!this.savedRange || !this.writingArea) return;
    if (!this.writingArea.contains(this.savedRange.commonAncestorContainer)) return;
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(this.savedRange);
  }

  placeCaretAtEnd() {
    if (!this.writingArea) return;
    const sel = window.getSelection();
    if (!sel) return;
    const range = document.createRange();
    range.selectNodeContents(this.writingArea);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
    this.savedRange = range.cloneRange();
  }

  insertCleanHtmlAtCursor(cleanHtml) {
    if (!cleanHtml) return;
    if (typeof document.execCommand === 'function') {
      try {
        if (document.execCommand('insertHTML', false, cleanHtml)) {
          this.saveSelection();
          return;
        }
      } catch {
        // Fallback manual sobre Range
      }
    }

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const tpl = document.createElement('template');
      tpl.innerHTML = cleanHtml;
      const frag = tpl.content;
      const lastNode = frag.lastChild;
      range.insertNode(frag);
      if (lastNode) {
        range.setStartAfter(lastNode);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        this.savedRange = range.cloneRange();
      }
    } else if (this.writingArea) {
      this.writingArea.insertAdjacentHTML('beforeend', cleanHtml);
    }
  }

  execFormat(command, value = null) {
    if (!this.writingArea) return;
    this.writingArea.focus();
    this.restoreSelection();
    this.commitHistoryNow();

    if (typeof document.execCommand === 'function') {
      document.execCommand(command, false, value);
    }

    this.saveSelection();
    this.commitHistoryNow();
    this.updateToolbarStates();
    this.onContentChange();
  }

  undo() {
    clearTimeout(this.snapshotTimer);
    if (this.writingArea) {
      const cleanCurrent = stripBibleReferenceMarkup(this.writingArea.innerHTML);
      if (cleanCurrent !== this.history.entries[this.history.index]) {
        this.history.push(cleanCurrent);
      }
    }
    const prevHtml = this.history.undo();
    if (prevHtml === null || !this.writingArea) return;

    this.isRestoringHistory = true;
    this.writingArea.innerHTML = prevHtml;
    this.isRestoringHistory = false;

    this.writingArea.focus();
    this.placeCaretAtEnd();
    this.updateHistoryButtons();
    this.updateToolbarStates();
    this.onHistoryRestored();
    this.onContentChange();
  }

  redo() {
    const nextHtml = this.history.redo();
    if (nextHtml === null || !this.writingArea) return;

    this.isRestoringHistory = true;
    this.writingArea.innerHTML = nextHtml;
    this.isRestoringHistory = false;

    this.writingArea.focus();
    this.placeCaretAtEnd();
    this.updateHistoryButtons();
    this.updateToolbarStates();
    this.onHistoryRestored();
    this.onContentChange();
  }

  updateHistoryButtons() {
    const undoBtn = document.querySelector('[data-editor-cmd="undo"]');
    const redoBtn = document.querySelector('[data-editor-cmd="redo"]');
    if (undoBtn) undoBtn.disabled = !this.history.canUndo();
    if (redoBtn) redoBtn.disabled = !this.history.canRedo();
  }

  updateToolbarStates() {
    document.querySelectorAll('[data-editor-cmd]').forEach((btn) => {
      const cmd = btn.getAttribute('data-editor-cmd');
      if (!cmd || ['undo', 'redo'].includes(cmd)) return;
      try {
        btn.classList.toggle('is-active', document.queryCommandState(cmd));
      } catch {
        // Ignorar si el navegador no soporta queryCommandState en ese comando
      }
    });
  }
}
