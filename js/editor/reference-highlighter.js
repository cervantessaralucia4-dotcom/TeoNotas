/**
 * Integración no destructiva del reconocimiento de referencias bíblicas en el editor.
 * - En el área contenteditable: resalta por segmentos/bloques preservando cursor, IME y formato,
 *   y limpia las marcas temporales antes de guardar para no alterar el contenido original.
 * - En Resumen, Aplicación personal y Texto principal: mantiene intactos los campos nativos
 *   y muestra tiras interactivas de referencias detectadas.
 */

import { getBookById } from '../bible/bible-catalog.js';
import { extractUniqueCanonicalRefs, findBibleReferences, parseSingleReference } from '../bible/reference-parser.js';

/**
 * Elimina las etiquetas visuales temporales de referencias bíblicas manteniendo el texto original.
 */
export function stripBibleReferenceMarkup(html) {
  if (!html) return '';
  const raw = String(html);

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const tpl = document.createElement('template');
    tpl.innerHTML = raw;
    tpl.content.querySelectorAll('[data-ref-token="true"]').forEach((span) => {
      const textNode = document.createTextNode(span.textContent || '');
      span.replaceWith(textNode);
    });
    tpl.content.normalize();
    return tpl.innerHTML;
  }

  return raw.replace(/<span\b[^>]*data-ref-token="true"[^>]*>([\s\S]*?)<\/span>/gi, '$1');
}

function getCaretTextOffsetInBlock(block, container, offset) {
  const range = document.createRange();
  range.selectNodeContents(block);
  range.setEnd(container, offset);
  return range.toString().length;
}

function setCaretTextOffsetInBlock(block, targetOffset) {
  const sel = window.getSelection();
  if (!sel) return;

  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, null);
  let current = walker.nextNode();
  let remaining = targetOffset;

  while (current) {
    const len = current.textContent.length;
    if (remaining <= len) {
      const range = document.createRange();
      range.setStart(current, remaining);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }
    remaining -= len;
    current = walker.nextNode();
  }

  // Fallback al final del bloque
  const fallback = document.createRange();
  fallback.selectNodeContents(block);
  fallback.collapse(false);
  sel.removeAllRanges();
  sel.addRange(fallback);
}

function buildRefSpan(match) {
  const span = document.createElement('span');
  span.className = 'bible-ref-token';
  span.setAttribute('data-ref-token', 'true');
  span.setAttribute('data-ref', match.canonicalRef);
  span.setAttribute('data-raw-ref', match.rawText);
  span.setAttribute('data-book-id', String(match.book.id));
  span.setAttribute('data-chapter', String(match.chapter));
  span.setAttribute('data-verse-label', match.verseLabel);
  span.setAttribute('data-verses', (match.verses || []).join(','));
  span.setAttribute('role', 'button');
  span.setAttribute('tabindex', '0');
  span.title = `Consultar ${match.canonicalRef}`;
  span.textContent = match.rawText;
  return span;
}

export class BibleReferenceHighlighter {
  constructor({
    writingArea,
    baseRefInput,
    baseRefStatusEl,
    baseRefStrip,
    summaryInput,
    summaryStrip,
    applicationInput,
    applicationStrip,
    onSelectReference,
    debounceMs = 260
  }) {
    this.writingArea = writingArea;
    this.baseRefInput = baseRefInput;
    this.baseRefStatusEl = baseRefStatusEl;
    this.baseRefStrip = baseRefStrip;
    this.summaryInput = summaryInput;
    this.summaryStrip = summaryStrip;
    this.applicationInput = applicationInput;
    this.applicationStrip = applicationStrip;
    this.onSelectReference = onSelectReference || (() => {});
    this.debounceMs = debounceMs;

    this.isComposing = false;
    this.writingTimer = null;
    this.fieldsTimer = null;
    this.isBound = false;
  }

  init() {
    if (this.isBound) return;
    this.isBound = true;

    if (this.writingArea) {
      this.writingArea.addEventListener('compositionstart', () => {
        this.isComposing = true;
      });
      this.writingArea.addEventListener('compositionend', () => {
        this.isComposing = false;
        this.scheduleWritingHighlight();
      });
      this.writingArea.addEventListener('input', () => {
        if (!this.isComposing) {
          this.scheduleWritingHighlight();
        }
      });

      // Delegación de clic / teclado sobre referencias resaltadas (sin interferir con selección de copia)
      this.writingArea.addEventListener('click', (e) => {
        const token = e.target.closest?.('[data-ref-token="true"]');
        if (!token) return;
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
          return;
        }
        e.preventDefault();
        this.emitFromElement(token);
      });

      this.writingArea.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target?.matches?.('[data-ref-token="true"]')) {
          e.preventDefault();
          this.emitFromElement(e.target);
        }
      });
    }

    [this.baseRefInput, this.summaryInput, this.applicationInput].forEach((inputEl) => {
      inputEl?.addEventListener('input', () => this.scheduleFieldsRefresh());
    });

    // Delegación de clic sobre tiras interactivas de Resumen / Aplicación / Texto base
    [this.baseRefStrip, this.summaryStrip, this.applicationStrip].forEach((stripEl) => {
      stripEl?.addEventListener('click', (e) => {
        const chip = e.target.closest?.('[data-ref-chip="true"]');
        if (!chip) return;
        this.emitFromElement(chip);
      });
    });
  }

  emitFromElement(el) {
    const book = getBookById(el.getAttribute('data-book-id'));
    if (!book) return;
    const chapter = parseInt(el.getAttribute('data-chapter'), 10);
    const versesAttr = el.getAttribute('data-verses') || '';
    const verses = versesAttr
      ? versesAttr.split(',').map((n) => parseInt(n, 10)).filter((n) => !Number.isNaN(n))
      : [];

    this.onSelectReference({
      canonicalRef: el.getAttribute('data-ref') || `${book.name} ${chapter}`,
      rawText: el.getAttribute('data-raw-ref') || el.textContent || '',
      book,
      chapter,
      verseLabel: el.getAttribute('data-verse-label') || 'Capítulo completo',
      verses
    });
  }

  scheduleWritingHighlight() {
    clearTimeout(this.writingTimer);
    this.writingTimer = setTimeout(() => {
      this.refreshWritingArea();
    }, this.debounceMs);
  }

  scheduleFieldsRefresh() {
    clearTimeout(this.fieldsTimer);
    this.fieldsTimer = setTimeout(() => {
      this.refreshAuxiliaryFields();
    }, 180);
  }

  refreshAll() {
    clearTimeout(this.writingTimer);
    clearTimeout(this.fieldsTimer);
    this.refreshWritingArea();
    this.refreshAuxiliaryFields();
  }

  /**
   * Procesa por bloques los nodos de texto del área de desarrollo sin mover el cursor ni alterar selección.
   */
  refreshWritingArea() {
    if (!this.writingArea || this.isComposing) return;

    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed && this.writingArea.contains(sel.anchorNode)) {
      // El usuario está seleccionando texto para copiar o formatear; no interrumpir
      return;
    }

    const blocks = this.getProcessableBlocks();
    for (const block of blocks) {
      this.processBlock(block, sel);
    }
  }

  getProcessableBlocks() {
    if (!this.writingArea) return [];
    const blockSelector = 'p, div, li, h2, h3, blockquote';
    const collected = [];
    Array.from(this.writingArea.children).forEach((el) => {
      const tag = el.tagName?.toLowerCase();
      if (tag === 'ul' || tag === 'ol') {
        collected.push(...Array.from(el.querySelectorAll('li')));
      } else if (el.matches?.(blockSelector)) {
        collected.push(el);
      }
    });
    if (collected.length > 0) return collected;
    return [this.writingArea];
  }

  processBlock(block, sel) {
    // Verificar si el bloque contiene nodos de texto o tokens existentes que hayan cambiado
    const existingTokens = Array.from(block.querySelectorAll('[data-ref-token="true"]'));
    const hasDirtyToken = existingTokens.some(
      (t) => t.textContent !== t.getAttribute('data-raw-ref')
    );
    const plainText = block.textContent || '';
    if (!hasDirtyToken && block._lastHighlightText === plainText) {
      return;
    }

    const matches = findBibleReferences(plainText);

    // Si ya coincide exactamente con los tokens actuales y no hay tokens sucios, no tocar el DOM
    if (!hasDirtyToken && existingTokens.length === matches.length) {
      const sameTokens = existingTokens.every(
        (t, idx) => t.textContent === matches[idx].rawText && t.getAttribute('data-ref') === matches[idx].canonicalRef
      );
      if (sameTokens) {
        block._lastHighlightText = plainText;
        return;
      }
    }

    const hasCaret = Boolean(
      sel &&
      sel.rangeCount > 0 &&
      sel.isCollapsed &&
      document.activeElement === this.writingArea &&
      block.contains(sel.getRangeAt(0).startContainer)
    );
    const caretOffset = hasCaret
      ? getCaretTextOffsetInBlock(block, sel.getRangeAt(0).startContainer, sel.getRangeAt(0).startOffset)
      : null;

    // Desenvolver tokens previos en este bloque para reevaluar segmentos limpios
    existingTokens.forEach((span) => {
      span.replaceWith(document.createTextNode(span.textContent || ''));
    });
    block.normalize();

    // Envolver referencias encontradas dentro de cada nodo de texto (preservando <b>, <i>, <u>, etc.)
    const textNodes = [];
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, null);
    let node = walker.nextNode();
    while (node) {
      if (node.textContent && node.textContent.trim()) {
        textNodes.push(node);
      }
      node = walker.nextNode();
    }

    for (const textNode of textNodes) {
      const nodeText = textNode.textContent;
      const nodeMatches = findBibleReferences(nodeText);
      if (nodeMatches.length === 0) continue;

      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      for (const match of nodeMatches) {
        if (match.start > lastIdx) {
          frag.appendChild(document.createTextNode(nodeText.slice(lastIdx, match.start)));
        }
        frag.appendChild(buildRefSpan(match));
        lastIdx = match.end;
      }
      if (lastIdx < nodeText.length) {
        frag.appendChild(document.createTextNode(nodeText.slice(lastIdx)));
      }
      textNode.replaceWith(frag);
    }

    if (hasCaret && caretOffset !== null) {
      setCaretTextOffsetInBlock(block, caretOffset);
    }
    block._lastHighlightText = block.textContent || '';
  }

  refreshAuxiliaryFields() {
    this.renderBaseRefFeedback();
    this.renderStripForTextarea(this.summaryInput, this.summaryStrip);
    this.renderStripForTextarea(this.applicationInput, this.applicationStrip);
  }

  renderBaseRefFeedback() {
    if (!this.baseRefInput) return;
    const raw = this.baseRefInput.value.trim();

    if (!raw) {
      if (this.baseRefStatusEl) {
        this.baseRefStatusEl.textContent = 'Texto base';
        this.baseRefStatusEl.className = 'badge';
      }
      if (this.baseRefStrip) {
        this.baseRefStrip.innerHTML = '';
        this.baseRefStrip.classList.add('hidden');
      }
      return;
    }

    const validMatches = findBibleReferences(raw);
    if (validMatches.length > 0) {
      if (this.baseRefStatusEl) {
        this.baseRefStatusEl.textContent = `${validMatches.length} cita(s) válida(s)`;
        this.baseRefStatusEl.className = 'badge badge-success';
      }
      this.renderChipsInto(this.baseRefStrip, validMatches);
    } else {
      const diag = parseSingleReference(raw);
      if (this.baseRefStatusEl) {
        this.baseRefStatusEl.textContent = diag && !diag.valid ? 'Referencia fuera de rango' : 'Referencia no reconocida';
        this.baseRefStatusEl.className = 'badge badge-accent';
      }
      if (this.baseRefStrip) {
        this.baseRefStrip.innerHTML = '';
        this.baseRefStrip.classList.add('hidden');
      }
    }
  }

  renderStripForTextarea(textarea, stripEl) {
    if (!textarea || !stripEl) return;
    const matches = findBibleReferences(textarea.value || '');
    this.renderChipsInto(stripEl, matches);
  }

  renderChipsInto(stripEl, matches) {
    if (!stripEl) return;
    stripEl.innerHTML = '';

    if (!matches || matches.length === 0) {
      stripEl.classList.add('hidden');
      return;
    }

    // Evitar chips duplicados en la misma tira
    const unique = [];
    const seen = new Set();
    for (const m of matches) {
      if (!seen.has(m.canonicalRef)) {
        seen.add(m.canonicalRef);
        unique.push(m);
      }
    }

    stripEl.classList.remove('hidden');
    for (const match of unique) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bible-ref-chip';
      btn.setAttribute('data-ref-chip', 'true');
      btn.setAttribute('data-ref', match.canonicalRef);
      btn.setAttribute('data-raw-ref', match.rawText);
      btn.setAttribute('data-book-id', String(match.book.id));
      btn.setAttribute('data-chapter', String(match.chapter));
      btn.setAttribute('data-verse-label', match.verseLabel);
      btn.setAttribute('data-verses', (match.verses || []).join(','));
      btn.textContent = match.canonicalRef;
      btn.title = `Consultar ${match.canonicalRef}`;
      stripEl.appendChild(btn);
    }
  }

  /**
   * Extrae todas las referencias canónicas válidas presentes en las 4 secciones de la nota.
   */
  getAllDetectedCanonicalRefs() {
    const cleanContent = this.writingArea ? stripBibleReferenceMarkup(this.writingArea.innerHTML) : '';
    const plainDevelopment = cleanContent
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
      .replace(/<[^>]+>/g, ' ');

    return extractUniqueCanonicalRefs(
      this.baseRefInput?.value || '',
      plainDevelopment,
      this.summaryInput?.value || '',
      this.applicationInput?.value || ''
    );
  }
}
