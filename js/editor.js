/**
 * Controlador del Editor de Apuntes en 4 Secciones:
 * 1. Título y Datos de la Reunión
 * 2. Texto Clave o Base
 * 3. Desarrollo del Discurso o Tema
 * 4. Resumen y Aplicación Personal
 */

import { StorageService, MEETING_TYPES } from './storage.js';
import { ICONS } from './icons.js';

export class NoteEditor {
  constructor(options = {}) {
    this.currentNote = null;
    this.saveTimeout = null;
    this.onNoteSaved = options.onNoteSaved || (() => {});
    this.onScripturesUpdated = options.onScripturesUpdated || (() => {});
    this.onOpenBiblePicker = options.onOpenBiblePicker || (() => {});

    this.initDOM();
    this.bindEvents();
  }

  initDOM() {
    // SECCIÓN 1: Título y Datos
    this.titleInput = document.getElementById('note-title-input');
    this.meetingTypeSelect = document.getElementById('note-type-select');
    this.speakerInput = document.getElementById('note-speaker-input');
    this.locationInput = document.getElementById('note-location-input');
    this.dateInput = document.getElementById('note-date-input');

    // SECCIÓN 2: Texto Clave o Base
    this.keyScriptureRef = document.getElementById('key-scripture-ref');
    this.keyScriptureText = document.getElementById('key-scripture-text');
    this.btnPickKeyScripture = document.getElementById('btn-pick-key-scripture');
    this.btnClearKeyScripture = document.getElementById('btn-clear-key-scripture');

    // SECCIÓN 3: Desarrollo del Discurso
    this.contentArea = document.getElementById('note-editor-content');

    // SECCIÓN 4: Resumen y Aplicación Personal
    this.summaryInput = document.getElementById('note-summary-input');
    this.applicationInput = document.getElementById('note-application-input');

    // Indicadores y Bandeja
    this.saveStatusEl = document.getElementById('save-status-indicator');
    this.mobileSaveStatusEl = document.getElementById('mobile-save-status');
    this.citedScripturesListEl = document.getElementById('cited-scriptures-list');
    this.citedScripturesCountEl = document.getElementById('cited-scriptures-count');

    // Cargar tipos de reunión en el selector
    this.meetingTypeSelect.innerHTML = '';
    Object.values(MEETING_TYPES).forEach(type => {
      const opt = document.createElement('option');
      opt.value = type.id;
      opt.textContent = type.label;
      this.meetingTypeSelect.appendChild(opt);
    });
  }

  bindEvents() {
    const triggerAutoSave = () => {
      this.showSavingStatus();
      clearTimeout(this.saveTimeout);
      this.saveTimeout = setTimeout(() => {
        this.saveCurrentNote();
      }, 500);
    };

    // Eventos Sección 1: Título y Datos
    const handleSec1Change = () => {
      this.updateAccordionSummaries();
      triggerAutoSave();
    };
    this.titleInput.addEventListener('input', handleSec1Change);
    this.speakerInput.addEventListener('input', handleSec1Change);
    this.locationInput.addEventListener('input', handleSec1Change);
    this.dateInput.addEventListener('change', handleSec1Change);
    this.meetingTypeSelect.addEventListener('change', () => {
      this.updateTypeBadgeStyle();
      this.updateAccordionSummaries();
      triggerAutoSave();
    });

    // Eventos Sección 2: Texto Clave
    this.keyScriptureRef.addEventListener('input', () => {
      this.extractAndUpdateScriptures();
      this.updateAccordionSummaries();
      triggerAutoSave();
    });
    this.keyScriptureText.addEventListener('input', () => {
      this.autoExpandTextarea(this.keyScriptureText);
      this.updateAccordionSummaries();
      triggerAutoSave();
    });

    this.btnPickKeyScripture?.addEventListener('click', () => {
      this.onOpenBiblePicker({ isKeyScripture: true });
    });

    this.btnClearKeyScripture?.addEventListener('click', () => {
      this.keyScriptureRef.value = '';
      this.keyScriptureText.value = '';
      this.autoExpandTextarea(this.keyScriptureText);
      this.extractAndUpdateScriptures();
      this.updateAccordionSummaries();
      triggerAutoSave();
    });

    // Acordeones colapsables de Secciones 1, 2 y 4
    document.querySelectorAll('.section-accordion-trigger').forEach(btn => {
      btn.addEventListener('click', () => {
        const sec = btn.closest('.accordion-section');
        if (!sec) return;
        const isExpanded = sec.getAttribute('data-expanded') !== 'false';
        this.setSectionExpanded(sec.id, !isExpanded);
      });
    });

    // Eventos Sección 3: Desarrollo del Discurso
    this.contentArea.addEventListener('input', () => {
      this.extractAndUpdateScriptures();
      triggerAutoSave();
    });

    // Selección continua y guardado
    this.contentArea.addEventListener('mouseup', () => this.saveSelection());
    this.contentArea.addEventListener('keyup', () => this.saveSelection());
    this.contentArea.addEventListener('touchend', () => this.saveSelection());
    document.addEventListener('selectionchange', () => {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        if (this.contentArea.contains(range.commonAncestorContainer)) {
          this.savedRange = range.cloneRange();
          this.updateToolbarStates();
        }
      }
    });

    // Botones de formato de texto en Toolbar (con prevención de pérdida de foco táctil)
    document.querySelectorAll('[data-format]').forEach(btn => {
      // Evitar que el botón robe el foco del área de texto al tocarlo en celular
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('pointerdown', (e) => e.preventDefault());
      btn.addEventListener('touchstart', () => this.saveSelection(), { passive: true });

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const cmd = btn.dataset.format;
        const val = btn.dataset.value || null;
        this.executeFormat(cmd, val);
      });
    });

    // Botones de colores resaltadores y quitar resaltado
    document.querySelectorAll('.hl-color-btn').forEach(hBtn => {
      hBtn.addEventListener('mousedown', (e) => e.preventDefault());
      hBtn.addEventListener('pointerdown', (e) => e.preventDefault());
      hBtn.addEventListener('touchstart', () => this.saveSelection(), { passive: true });

      hBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const color = hBtn.dataset.color;
        this.applyHighlight(color);
      });
    });

    // Botones para insertar texto bíblico en el desarrollo
    document.querySelectorAll('.btn-open-bible-picker').forEach(btn => {
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        this.saveSelection();
        this.onOpenBiblePicker({ isKeyScripture: false });
      });
    });

    // Eventos Sección 4: Resumen y Aplicación Personal
    this.summaryInput.addEventListener('input', () => {
      this.autoExpandTextarea(this.summaryInput);
      this.updateAccordionSummaries();
      triggerAutoSave();
    });
    this.applicationInput.addEventListener('input', () => {
      this.autoExpandTextarea(this.applicationInput);
      this.updateAccordionSummaries();
      triggerAutoSave();
    });

    // Atajo de teclado: Ctrl+Alt+B
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && e.altKey) {
        e.preventDefault();
        this.saveSelection();
        this.onOpenBiblePicker({ isKeyScripture: false });
      }
    });

    // Interacciones dentro de tarjetas bíblicas (colapsar/expandir, menú ⋯, copiar, editar, quitar)
    this.contentArea.addEventListener('click', (e) => {
      const card = e.target.closest('.bible-quote-card');

      // Cerrar otros popovers abiertos si el clic no es en el botón ⋯ de esta tarjeta
      if (!e.target.closest('.btn-quote-menu')) {
        this.closeQuoteMenus(card);
      }

      if (!card) return;

      // 1. Expandir o colapsar cita
      if (e.target.closest('.quote-ref-btn') || e.target.closest('.btn-toggle-quote')) {
        e.preventDefault();
        const isCollapsed = card.getAttribute('data-collapsed') === 'true';
        card.setAttribute('data-collapsed', isCollapsed ? 'false' : 'true');
        triggerAutoSave();
        return;
      }

      // 2. Abrir menú contextual "⋯"
      const menuBtn = e.target.closest('.btn-quote-menu');
      if (menuBtn) {
        e.preventDefault();
        e.stopPropagation();
        const popover = card.querySelector('.quote-card-popover');
        const willOpen = popover && !popover.classList.contains('open');
        this.closeQuoteMenus();
        if (popover && willOpen) {
          popover.classList.add('open');
          menuBtn.setAttribute('aria-expanded', 'true');
        }
        return;
      }

      // 3. Editar texto de la cita
      if (e.target.closest('.btn-quote-edit')) {
        e.preventDefault();
        this.closeQuoteMenus();
        card.setAttribute('data-collapsed', 'false');
        const qText = card.querySelector('.quote-text');
        qText?.focus();
        return;
      }

      // 4. Copiar referencia y texto
      if (e.target.closest('.btn-quote-copy')) {
        e.preventDefault();
        this.closeQuoteMenus();
        const ref = card.getAttribute('data-ref') || '';
        const text = card.querySelector('.quote-text')?.innerText?.trim() || '';
        const payload = text ? `${ref} (TNM): ${text}` : `${ref} (TNM)`;
        navigator.clipboard?.writeText(payload).then(() => {
          this.showToast(`Copiado: ${ref}`);
        });
        return;
      }

      // 5. Quitar cita (soporte legado .btn-remove-quote dentro del menú o directo)
      if (e.target.closest('.btn-remove-quote')) {
        e.preventDefault();
        card.remove();
        this.extractAndUpdateScriptures();
        triggerAutoSave();
      }
    });

    // Cerrar popovers de citas al tocar fuera del editor
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.bible-quote-card')) {
        this.closeQuoteMenus();
      }
    });
  }

  closeQuoteMenus(exceptCard = null) {
    this.contentArea.querySelectorAll('.quote-card-popover.open').forEach(pop => {
      if (exceptCard && exceptCard.contains(pop)) return;
      pop.classList.remove('open');
      pop.closest('.bible-quote-card')?.querySelector('.btn-quote-menu')?.setAttribute('aria-expanded', 'false');
    });
  }

  setSectionExpanded(sectionId, expanded) {
    const sec = document.getElementById(sectionId);
    if (!sec) return;
    sec.setAttribute('data-expanded', expanded ? 'true' : 'false');
    const trigger = sec.querySelector('.section-accordion-trigger');
    if (trigger) trigger.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  }

  updateAccordionSummaries() {
    const s1 = document.getElementById('sec1-preview-summary');
    if (s1) {
      const title = this.titleInput?.value?.trim();
      const speaker = this.speakerInput?.value?.trim();
      const parts = [title || 'Sin título', speaker].filter(Boolean);
      s1.textContent = parts.join(' · ');
    }

    const s2 = document.getElementById('sec2-preview-summary');
    if (s2) {
      const ref = this.keyScriptureRef?.value?.trim();
      s2.textContent = ref || 'Sin texto base';
    }

    const s4 = document.getElementById('sec4-preview-summary');
    if (s4) {
      const hasSum = Boolean(this.summaryInput?.value?.trim());
      const hasApp = Boolean(this.applicationInput?.value?.trim());
      if (hasSum && hasApp) s4.textContent = 'Resumen y meta completados';
      else if (hasSum) s4.textContent = 'Con resumen';
      else if (hasApp) s4.textContent = 'Con aplicación personal';
      else s4.textContent = 'Pendiente';
    }
  }

  saveSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const r = sel.getRangeAt(0);
      if (this.contentArea.contains(r.commonAncestorContainer)) {
        this.savedRange = r.cloneRange();
      }
    }
  }

  restoreSelection() {
    if (this.savedRange) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(this.savedRange);
    }
  }

  selectWordAtCursor() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    const node = range.startContainer;
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent;
      let start = range.startOffset;
      let end = range.startOffset;
      const isWordChar = (c) => c && /[a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ]/.test(c);
      while (start > 0 && isWordChar(text[start - 1])) start--;
      while (end < text.length && isWordChar(text[end])) end++;
      if (end > start) {
        range.setStart(node, start);
        range.setEnd(node, end);
        sel.removeAllRanges();
        sel.addRange(range);
        this.savedRange = range.cloneRange();
      }
    }
  }

  executeFormat(command, value = null) {
    this.contentArea.focus();
    this.restoreSelection();

    // En móviles: Si el cursor está colapsado en una palabra, seleccionar automáticamente esa palabra
    const sel = window.getSelection();
    if (sel && sel.isCollapsed && ['bold', 'italic', 'underline'].includes(command)) {
      this.selectWordAtCursor();
    }

    if (command === 'formatBlock') {
      document.execCommand('formatBlock', false, value);
    } else if (command === 'callout') {
      this.insertCalloutBlock(value || 'key-points');
    } else {
      document.execCommand(command, false, value);
    }
    
    this.saveSelection();
    this.updateToolbarStates();
    this.saveCurrentNote();
  }

  updateToolbarStates() {
    document.querySelectorAll('[data-format]').forEach(btn => {
      const cmd = btn.dataset.format;
      if (['bold', 'italic', 'underline'].includes(cmd)) {
        try {
          const isActive = document.queryCommandState(cmd);
          btn.classList.toggle('active', isActive);
        } catch (e) {}
      }
    });
  }

  applyHighlight(color = '#fef08a') {
    this.contentArea.focus();
    this.restoreSelection();

    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;

    let range = sel.getRangeAt(0);

    // Si el cursor está sobre una palabra sin seleccionar, auto-seleccionar la palabra
    if (sel.isCollapsed) {
      this.selectWordAtCursor();
      range = sel.getRangeAt(0);
    }

    // Verificar si estamos dentro de un elemento <mark> o .note-highlight existente
    let currentMark = null;
    let parentNode = range.commonAncestorContainer;
    if (parentNode.nodeType === Node.TEXT_NODE) parentNode = parentNode.parentNode;
    if (parentNode && parentNode.closest) {
      currentMark = parentNode.closest('.note-highlight, mark');
    }

    // Si se presiona "Quitar resaltado" (transparent) o si se pulsa el mismo color (toggle):
    if (color === 'transparent' || !color || (currentMark && currentMark.dataset.hlColor === color)) {
      if (currentMark) {
        const p = currentMark.parentNode;
        while (currentMark.firstChild) {
          p.insertBefore(currentMark.firstChild, currentMark);
        }
        currentMark.remove();
        this.saveSelection();
        this.saveCurrentNote();
        this.showToast('Resaltado eliminado');
      }
      return;
    }

    // Si ya estamos dentro de un resaltado pero cambiamos de color:
    if (currentMark) {
      currentMark.style.backgroundColor = color;
      currentMark.dataset.hlColor = color;
      this.saveSelection();
      this.saveCurrentNote();
      return;
    }

    // Si hay texto seleccionado, aplicar el color sin atrapar el cursor
    if (!range.collapsed) {
      const span = document.createElement('mark');
      span.className = 'note-highlight';
      span.dataset.hlColor = color;
      span.style.backgroundColor = color;
      span.style.padding = '0.08rem 0.2rem';
      span.style.borderRadius = '3px';

      try {
        span.appendChild(range.extractContents());
        range.insertNode(span);

        // NODO SEPARADOR NEUTRO: Garantiza que lo que se escriba después NO herede el color
        const spacer = document.createTextNode('\u200B');
        if (span.nextSibling) {
          span.parentNode.insertBefore(spacer, span.nextSibling);
        } else {
          span.parentNode.appendChild(spacer);
        }

        const nextRange = document.createRange();
        nextRange.setStartAfter(spacer);
        nextRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nextRange);
        this.savedRange = nextRange.cloneRange();
      } catch (err) {
        // Fallback estándar en caso de selecciones anidadas
        document.execCommand('hiliteColor', false, color);
      }

      this.saveCurrentNote();
    }
  }

  insertCalloutBlock(type = 'key-points') {
    const titles = {
      'key-points': 'Punto Clave del Discurso',
      'application': 'Aplicación Personal y Metas',
      'scripture-container': 'Textos Bíblicos Destacados'
    };

    const callout = document.createElement('div');
    callout.className = `note-callout ${type}`;
    callout.innerHTML = `
      <h4>${titles[type] || 'Punto Clave'}</h4>
      <p>Escribe aquí...</p>
    `;

    this.insertNodeAtCursor(callout);
  }

  /**
   * Asigna el Texto Base o Clave en la Sección 2
   */
  setKeyScripture({ citation, text }) {
    this.keyScriptureRef.value = citation || '';
    this.keyScriptureText.value = text || '';
    this.autoExpandTextarea(this.keyScriptureText);
    this.setSectionExpanded('sec-card-2', true);
    this.extractAndUpdateScriptures();
    this.updateAccordionSummaries();
    this.saveCurrentNote();
    this.showToast(`Texto base asignado: ${citation}`);
  }

  buildQuoteCardElement({ citation, text = '', source = 'TNM', collapsed = false }) {
    const cleanText = (text || '').trim();
    const isCollapsed = collapsed || !cleanText;
    const sourceLabel = source || 'TNM';
    const quoteCard = document.createElement('div');
    quoteCard.className = 'bible-quote-card';
    quoteCard.setAttribute('data-ref', citation);
    quoteCard.setAttribute('data-source', sourceLabel);
    quoteCard.setAttribute('data-collapsed', isCollapsed ? 'true' : 'false');
    quoteCard.setAttribute('contenteditable', 'false');
    quoteCard.innerHTML = `
      <div class="quote-header">
        <button type="button" class="quote-ref-btn" title="Toca para mostrar u ocultar el texto">
          ${ICONS.book(14)}
          <span class="quote-ref-text">${citation}</span>
          <span class="quote-source-inline">· ${sourceLabel}</span>
        </button>
        <div class="quote-actions">
          <button type="button" class="btn-toggle-quote" aria-label="Expandir o colapsar texto bíblico" title="Expandir / colapsar">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <button type="button" class="btn-quote-menu" aria-label="Opciones de la cita" aria-expanded="false" title="Opciones">
            ${ICONS.more(15)}
          </button>
          <div class="quote-card-popover" role="menu">
            <button type="button" class="quote-pop-item btn-quote-edit" role="menuitem">${ICONS.edit(14)} Editar texto</button>
            <button type="button" class="quote-pop-item btn-quote-copy" role="menuitem">${ICONS.copy(14)} Copiar cita</button>
            <button type="button" class="quote-pop-item danger btn-remove-quote" role="menuitem">${ICONS.trash(14)} Quitar cita</button>
          </div>
        </div>
      </div>
      <p class="quote-text" contenteditable="true">${cleanText ? `"${cleanText.replace(/^"|"$/g, '')}"` : ''}</p>
    `;
    return quoteCard;
  }

  /**
   * Evita anidar tarjetas de cita o callouts unas dentro de otras.
   */
  ensureSafeTopLevelRange() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    let node = sel.getRangeAt(0).commonAncestorContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    const enclosingCard = node?.closest?.('.bible-quote-card, .note-callout');
    if (enclosingCard && this.contentArea.contains(enclosingCard)) {
      const safeRange = document.createRange();
      safeRange.setStartAfter(enclosingCard);
      safeRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(safeRange);
      this.savedRange = safeRange.cloneRange();
    }
  }

  /**
   * Normaliza tarjetas de citas guardadas en versiones anteriores y elimina anidamientos.
   */
  normalizeLoadedQuoteCards() {
    const cards = Array.from(this.contentArea.querySelectorAll('.bible-quote-card'));
    cards.forEach(card => {
      // Si estuviera anidada dentro de otra tarjeta, sacarla justo después de la tarjeta padre
      const parentCard = card.parentElement?.closest('.bible-quote-card');
      if (parentCard && parentCard.parentNode) {
        parentCard.parentNode.insertBefore(card, parentCard.nextSibling);
      }

      const ref = card.getAttribute('data-ref') || card.querySelector('.quote-ref-text, .quote-ref')?.textContent?.replace(/\(TNM\)/gi, '').trim() || 'Cita bíblica';
      const rawTextEl = card.querySelector('.quote-text');
      let text = rawTextEl ? rawTextEl.textContent.trim() : '';
      if (text === '(Texto bíblico citado)') text = '';

      const hadCollapseAttr = card.hasAttribute('data-collapsed');
      const collapsed = hadCollapseAttr ? card.getAttribute('data-collapsed') === 'true' : !text;

      // Solo reconstruir si aún tiene formato antiguo sin .btn-quote-menu
      if (!card.querySelector('.btn-quote-menu')) {
        const upgraded = this.buildQuoteCardElement({ citation: ref, text, collapsed });
        card.replaceWith(upgraded);
      }
    });
  }

  /**
   * Inserta un texto bíblico secundario dentro de la Sección 3 (Desarrollo)
   */
  insertScripture({ citation, text, source = 'TNM', style = 'quote' }) {
    this.contentArea.focus();
    this.restoreSelection();
    this.ensureSafeTopLevelRange();

    if (style === 'quote') {
      const quoteCard = this.buildQuoteCardElement({ citation, text, source, collapsed: !text });
      this.insertNodeAtCursor(quoteCard);

      const p = document.createElement('p');
      p.innerHTML = '<br>';
      quoteCard.parentNode.insertBefore(p, quoteCard.nextSibling);

      const range = document.createRange();
      range.setStart(p, 0);
      range.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      this.savedRange = range.cloneRange();

    } else if (style === 'chip') {
      const chip = document.createElement('span');
      chip.className = 'scripture-inline-chip';
      chip.setAttribute('data-ref', citation);
      chip.setAttribute('contenteditable', 'false');
      chip.innerHTML = `${ICONS.book(13)} ${citation}`;
      
      this.insertNodeAtCursor(chip);

      const space = document.createTextNode(' ');
      chip.parentNode.insertBefore(space, chip.nextSibling);
    }

    this.extractAndUpdateScriptures();
    this.saveCurrentNote();
  }

  insertNodeAtCursor(node) {
    const sel = window.getSelection();
    if (sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      this.contentArea.appendChild(node);
    }
  }

  extractAndUpdateScriptures() {
    const foundScriptures = new Set();

    // 1. Texto Base (Sección 2)
    const baseRef = this.keyScriptureRef?.value?.trim();
    if (baseRef) {
      foundScriptures.add(baseRef);
    }

    // 2. Tarjetas de citas en Desarrollo (Sección 3)
    this.contentArea.querySelectorAll('.bible-quote-card').forEach(el => {
      const ref = el.getAttribute('data-ref');
      if (ref) foundScriptures.add(ref);
    });

    // 3. Chips inline en Desarrollo
    this.contentArea.querySelectorAll('.scripture-inline-chip').forEach(el => {
      const ref = el.getAttribute('data-ref');
      if (ref) foundScriptures.add(ref);
    });

    const scripturesList = Array.from(foundScriptures);
    if (this.currentNote) {
      this.currentNote.scriptures = scripturesList;
    }

    this.renderCitedScriptures(scripturesList);
    this.onScripturesUpdated(scripturesList);
  }

  renderCitedScriptures(scriptures = []) {
    this.citedScripturesCountEl.textContent = scriptures.length;
    this.citedScripturesListEl.innerHTML = '';

    if (scriptures.length === 0) {
      this.citedScripturesListEl.innerHTML = `
        <div class="empty-scriptures-msg">
          <span>Aún no hay textos registrados en esta reunión.</span>
          <button class="btn btn-sm btn-outline btn-open-bible-picker">
            ${ICONS.bookPlus(14)} Citar primer texto
          </button>
        </div>
      `;
      this.citedScripturesListEl.querySelector('.btn-open-bible-picker')?.addEventListener('click', () => {
        this.saveSelection();
        this.onOpenBiblePicker({ isKeyScripture: false });
      });
      return;
    }

    const baseRef = this.keyScriptureRef?.value?.trim();

    scriptures.forEach(sc => {
      const isBase = sc === baseRef;
      const item = document.createElement('div');
      item.className = `cited-scripture-item ${isBase ? 'is-base-scripture' : ''}`;
      item.innerHTML = `
        <div class="cited-sc-main">
          <span class="sc-icon">${isBase ? ICONS.starFilled(14) : ICONS.book(14)}</span>
          <span class="sc-text">${sc} ${isBase ? '<small style="color:var(--accent-gold);">(Texto Base)</small>' : ''}</span>
        </div>
        <div class="sc-actions">
          <button class="btn-icon-xs btn-jump-sc" title="Localizar en la nota">${ICONS.target(14)}</button>
          <button class="btn-icon-xs btn-copy-sc" title="Copiar referencia">${ICONS.copy(14)}</button>
        </div>
      `;

      item.querySelector('.btn-copy-sc').addEventListener('click', () => {
        navigator.clipboard.writeText(sc);
        this.showToast(`Copiado: ${sc}`);
      });

      item.querySelector('.btn-jump-sc').addEventListener('click', () => {
        if (isBase) {
          this.keyScriptureRef.scrollIntoView({ behavior: 'smooth', block: 'center' });
          this.keyScriptureRef.focus();
        } else {
          const target = this.contentArea.querySelector(`[data-ref="${sc}"]`);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.classList.add('pulse-highlight');
            setTimeout(() => target.classList.remove('pulse-highlight'), 1600);
          }
        }
      });

      this.citedScripturesListEl.appendChild(item);
    });
  }

  loadNote(note) {
    if (!note) return;
    this.currentNote = { ...note };

    // SECCIÓN 1: Título y Datos
    this.titleInput.value = note.title || '';
    this.meetingTypeSelect.value = note.type || 'fin_semana';
    this.speakerInput.value = note.speaker || '';
    this.locationInput.value = note.location || '';
    this.dateInput.value = note.date || '';

    // SECCIÓN 2: Texto Clave
    this.keyScriptureRef.value = note.keyScripture?.ref || '';
    this.keyScriptureText.value = note.keyScripture?.text || '';

    // SECCIÓN 3: Desarrollo
    this.contentArea.innerHTML = note.content || '<p></p>';
    this.normalizeLoadedQuoteCards();

    // SECCIÓN 4: Resumen y Aplicación
    this.summaryInput.value = note.summary || '';
    this.applicationInput.value = note.application || '';

    // Autoajuste de altura en textareas para celulares y tablets
    this.autoExpandTextarea(this.keyScriptureText);
    this.autoExpandTextarea(this.summaryInput);
    this.autoExpandTextarea(this.applicationInput);

    // En móvil, colapsar Datos/Base/Resumen si la nota ya tiene contenido para priorizar lectura
    if (window.innerWidth <= 768) {
      const hasMeta = Boolean(note.title && note.title !== 'Apunte sin título');
      this.setSectionExpanded('sec-card-1', !hasMeta);
      this.setSectionExpanded('sec-card-2', !Boolean(note.keyScripture?.ref && hasMeta));
      this.setSectionExpanded('sec-card-4', true);
    }

    this.updateAccordionSummaries();
    this.updateTypeBadgeStyle();
    this.extractAndUpdateScriptures();
    this.showSavedStatus();
  }

  autoExpandTextarea(textarea) {
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.max(textarea.scrollHeight, 44)}px`;
  }

  saveCurrentNote() {
    if (!this.currentNote) return;

    // SECCIÓN 1
    this.currentNote.title = this.titleInput.value.trim() || 'Apunte sin título';
    this.currentNote.type = this.meetingTypeSelect.value;
    this.currentNote.speaker = this.speakerInput.value.trim();
    this.currentNote.location = this.locationInput.value.trim();
    this.currentNote.date = this.dateInput.value;

    // SECCIÓN 2
    this.currentNote.keyScripture = {
      ref: this.keyScriptureRef.value.trim(),
      text: this.keyScriptureText.value.trim()
    };

    // SECCIÓN 3
    this.currentNote.content = this.contentArea.innerHTML;

    // SECCIÓN 4
    this.currentNote.summary = this.summaryInput.value.trim();
    this.currentNote.application = this.applicationInput.value.trim();

    const saved = StorageService.saveNote(this.currentNote);
    this.currentNote = saved;

    this.showSavedStatus();
    this.onNoteSaved(saved);
  }

  showSavingStatus() {
    if (this.saveStatusEl) {
      this.saveStatusEl.textContent = 'Guardando...';
      this.saveStatusEl.className = 'save-status saving';
    }
    if (this.mobileSaveStatusEl) {
      this.mobileSaveStatusEl.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`;
      this.mobileSaveStatusEl.className = 'mobile-save-icon saving';
      this.mobileSaveStatusEl.setAttribute('aria-label', 'Guardando cambios');
      this.mobileSaveStatusEl.title = 'Guardando...';
    }
  }

  showSavedStatus() {
    if (this.saveStatusEl) {
      this.saveStatusEl.innerHTML = `Guardado ${ICONS.check(13)}`;
      this.saveStatusEl.className = 'save-status saved';
    }
    if (this.mobileSaveStatusEl) {
      this.mobileSaveStatusEl.innerHTML = ICONS.check(16);
      this.mobileSaveStatusEl.className = 'mobile-save-icon saved';
      this.mobileSaveStatusEl.setAttribute('aria-label', 'Estado de guardado: Guardado');
      this.mobileSaveStatusEl.title = 'Guardado automáticamente';
    }
  }

  updateTypeBadgeStyle() {
    const val = this.meetingTypeSelect.value;
    const typeInfo = Object.values(MEETING_TYPES).find(t => t.id === val);
    if (typeInfo) {
      this.meetingTypeSelect.style.borderLeftColor = typeInfo.color;
    }
  }

  showToast(message) {
    let toast = document.getElementById('app-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'app-toast';
      toast.className = 'app-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('visible');
    setTimeout(() => {
      toast.classList.remove('visible');
    }, 2400);
  }
}
