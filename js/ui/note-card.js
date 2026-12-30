/**
 * Componente reutilizable de tarjeta de nota (Dashboard, Búsqueda rápida y Mi biblioteca).
 * Escapa todo contenido de usuario antes de renderizar.
 */

import { escapeHtml, formatRelativeDateTime, formatShortDate, stripHtml } from '../core/sanitize.js';
import { getMeetingTypeMeta } from '../core/meeting-types.js';
import { ICONS } from './icons.js';

function safeHexColor(color, fallback = '#263B57') {
  const raw = String(color || '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(raw) ? raw : fallback;
}

export function buildNoteExcerpt(note, maxLen = 130) {
  const plainContent = stripHtml(note.content);
  const baseText = plainContent || note.summary || note.mainBibleText?.text || note.personalApplication || '';
  if (!baseText) return 'Sin contenido escrito todavía.';
  if (baseText.length <= maxLen) return baseText;
  return `${baseText.slice(0, maxLen).trim()}…`;
}

export function createNoteCardElement(
  note,
  {
    foldersMap = null,
    categoriesMap = null,
    showClassification = false,
    selectable = false,
    isSelected = false,
    onSelectToggle,
    onOpen,
    onToggleFavorite,
    onMoveFolder,
    onEditClassification,
    onDuplicate,
    onExport,
    onDelete
  } = {}
) {
  const meta = getMeetingTypeMeta(note.meetingType);
  const titleText = note.title?.trim() || 'Nota sin título';
  const excerptText = buildNoteExcerpt(note);
  const meetingDateLabel = formatShortDate(note.meetingDate);
  const updatedLabel = formatRelativeDateTime(note.updatedAt);

  const refBadge = note.mainBibleText?.ref
    ? `<span class="badge badge-accent">${escapeHtml(note.mainBibleText.ref)}</span>`
    : '';

  const folderObj = foldersMap && note.folderId ? foldersMap.get(note.folderId) : null;
  const folderName = folderObj ? folderObj.name : 'Sin carpeta';
  const folderDot = folderObj
    ? `<span class="color-dot" style="background:${safeHexColor(folderObj.color)};"></span>`
    : '';

  const cats = (note.categoryIds || [])
    .map((id) => categoriesMap?.get(id))
    .filter(Boolean);
  const visibleCats = cats.slice(0, 2);
  const extraCats = cats.length > 2 ? `<span class="badge">+${cats.length - 2}</span>` : '';

  const tagsHtml = (note.tags || [])
    .slice(0, 2)
    .map((t) => `<span class="note-tag-pill">#${escapeHtml(t)}</span>`)
    .join('');

  const hasActionsMenu = Boolean(onMoveFolder || onEditClassification || onDuplicate || onExport || onDelete);

  const card = document.createElement('article');
  card.className = `recent-note-card ${isSelected ? 'is-selected-card' : ''}`;
  card.setAttribute('tabindex', '0');
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', `Abrir nota: ${titleText}`);
  card.dataset.noteId = note.id;

  card.innerHTML = `
    <div class="recent-note-top">
      <div class="recent-note-badges">
        ${selectable ? `
          <label class="note-select-label" title="Seleccionar nota para exportar">
            <input type="checkbox" class="note-select-checkbox" ${isSelected ? 'checked' : ''} aria-label="Seleccionar ${escapeHtml(titleText)}">
          </label>
        ` : ''}
        <span class="badge badge-primary">${escapeHtml(meta.shortLabel)}</span>
        ${refBadge}
      </div>
      <div class="note-card-actions-group">
        <button type="button" class="favorite-toggle-btn ${note.isFavorite ? 'is-active' : ''}" aria-label="${note.isFavorite ? 'Quitar de favoritas' : 'Marcar como favorita'}" aria-pressed="${note.isFavorite ? 'true' : 'false'}" title="${note.isFavorite ? 'Quitar de favoritas' : 'Marcar como favorita'}">
          ${note.isFavorite ? ICONS.starFilled(16) : ICONS.star(16)}
        </button>
        ${hasActionsMenu ? `
          <div class="dropdown note-card-dropdown">
            <button type="button" class="favorite-toggle-btn dropdown-trigger" aria-haspopup="true" aria-expanded="false" aria-label="Acciones de la nota" title="Más opciones">
              ${ICONS.more(16)}
            </button>
            <div class="dropdown-menu" role="menu">
              ${onMoveFolder ? `<button type="button" class="dropdown-item btn-card-move" role="menuitem">${ICONS.folder(14)} <span>Mover a carpeta</span></button>` : ''}
              ${onEditClassification ? `<button type="button" class="dropdown-item btn-card-classify" role="menuitem">${ICONS.tag(14)} <span>Editar clasificación</span></button>` : ''}
              ${onExport ? `<button type="button" class="dropdown-item btn-card-export" role="menuitem">${ICONS.download(14)} <span>Exportar</span></button>` : ''}
              ${onDuplicate ? `<button type="button" class="dropdown-item btn-card-duplicate" role="menuitem">${ICONS.copy(14)} <span>Duplicar nota</span></button>` : ''}
              ${onDelete ? `<div class="dropdown-divider"></div><button type="button" class="dropdown-item is-danger btn-card-delete" role="menuitem">${ICONS.trash(14)} <span>Eliminar nota</span></button>` : ''}
            </div>
          </div>
        ` : ''}
      </div>
    </div>

    <h4 class="recent-note-title">${escapeHtml(titleText)}</h4>
    ${note.speaker ? `<div class="note-card-speaker">${ICONS.user(13)} <span>${escapeHtml(note.speaker)}</span></div>` : ''}
    <p class="recent-note-excerpt">${escapeHtml(excerptText)}</p>

    ${showClassification ? `
      <div class="note-card-taxonomy">
        <span class="note-folder-pill">${folderDot}${ICONS.folder(12)} <span>${escapeHtml(folderName)}</span></span>
        ${visibleCats.map((c) => `<span class="badge" style="border-left:3px solid ${safeHexColor(c.color)};">${escapeHtml(c.name)}</span>`).join('')}
        ${extraCats}
        ${tagsHtml}
      </div>
    ` : ''}

    <div class="recent-note-footer">
      <span>Fecha: ${escapeHtml(meetingDateLabel)}</span>
      <span>Editado: ${escapeHtml(updatedLabel)}</span>
    </div>
  `;

  card.addEventListener('click', (e) => {
    if (e.target.closest('button') || e.target.closest('.dropdown-menu') || e.target.closest('.note-select-label')) return;
    if (selectable && e.ctrlKey) {
      onSelectToggle?.(note.id, !isSelected);
      return;
    }
    onOpen?.(note.id);
  });

  const selectBox = card.querySelector('.note-select-checkbox');
  selectBox?.addEventListener('click', (e) => e.stopPropagation());
  selectBox?.addEventListener('change', (e) => {
    onSelectToggle?.(note.id, e.target.checked);
  });

  card.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) {
      e.preventDefault();
      onOpen?.(note.id);
    }
  });

  const favBtn = card.querySelector('.favorite-toggle-btn');
  favBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    onToggleFavorite?.(note.id);
  });

  card.querySelector('.btn-card-move')?.addEventListener('click', (e) => {
    e.stopPropagation();
    card.querySelector('.note-card-dropdown')?.classList.remove('is-open');
    onMoveFolder?.(note);
  });

  card.querySelector('.btn-card-classify')?.addEventListener('click', (e) => {
    e.stopPropagation();
    card.querySelector('.note-card-dropdown')?.classList.remove('is-open');
    onEditClassification?.(note);
  });

  card.querySelector('.btn-card-export')?.addEventListener('click', (e) => {
    e.stopPropagation();
    card.querySelector('.note-card-dropdown')?.classList.remove('is-open');
    onExport?.(note);
  });

  card.querySelector('.btn-card-duplicate')?.addEventListener('click', (e) => {
    e.stopPropagation();
    card.querySelector('.note-card-dropdown')?.classList.remove('is-open');
    onDuplicate?.(note);
  });

  card.querySelector('.btn-card-delete')?.addEventListener('click', (e) => {
    e.stopPropagation();
    card.querySelector('.note-card-dropdown')?.classList.remove('is-open');
    onDelete?.(note);
  });

  return card;
}
