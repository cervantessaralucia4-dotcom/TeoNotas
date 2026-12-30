/**
 * Librería centralizada de iconos vectoriales SVG (TeoNotas 2.0)
 */

export const ICONS = {
  book: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/>
      <path d="M8 7h8"/>
      <path d="M8 11h8"/>
    </svg>`,

  bookOpen: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
    </svg>`,

  home: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
      <polyline points="9 22 9 12 15 12 15 22"/>
    </svg>`,

  note: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/>
      <polyline points="14 2 14 8 20 8"/>
      <line x1="16" y1="13" x2="8" y2="13"/>
      <line x1="16" y1="17" x2="8" y2="17"/>
    </svg>`,

  notesList: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M4 6h16"/>
      <path d="M4 12h16"/>
      <path d="M4 18h10"/>
    </svg>`,

  grid: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1"/>
      <rect x="14" y="3" width="7" height="7" rx="1"/>
      <rect x="3" y="14" width="7" height="7" rx="1"/>
      <rect x="14" y="14" width="7" height="7" rx="1"/>
    </svg>`,

  edit: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>
      <path d="m15 5 4 4"/>
    </svg>`,

  plus: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <line x1="12" y1="5" x2="12" y2="19"/>
      <line x1="5" y1="12" x2="19" y2="12"/>
    </svg>`,

  settings: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <circle cx="12" cy="12" r="3"/>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
    </svg>`,

  search: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <circle cx="11" cy="11" r="8"/>
      <line x1="21" y1="21" x2="16.65" y2="16.65"/>
    </svg>`,

  star: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
    </svg>`,

  starFilled: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" class="svg-icon filled" aria-hidden="true">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
    </svg>`,

  calendar: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="2"/>
      <line x1="16" y1="2" x2="16" y2="6"/>
      <line x1="8" y1="2" x2="8" y2="6"/>
      <line x1="3" y1="10" x2="21" y2="10"/>
    </svg>`,

  building: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <rect x="4" y="2" width="16" height="20" rx="2"/>
      <path d="M9 22v-4h6v4"/>
      <path d="M8 6h.01"/><path d="M16 6h.01"/>
      <path d="M8 10h.01"/><path d="M16 10h.01"/>
    </svg>`,

  tent: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M3.5 21 12 3l8.5 18"/>
      <path d="M12 3v18"/>
    </svg>`,

  user: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/>
      <circle cx="12" cy="7" r="4"/>
    </svg>`,

  sun: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <circle cx="12" cy="12" r="4"/>
      <path d="M12 2v2"/><path d="M12 20v2"/>
      <path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/>
      <path d="M2 12h2"/><path d="M20 12h2"/>
      <path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>
    </svg>`,

  moon: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>
    </svg>`,

  scroll: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M8 2h8a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4Z"/>
      <path d="M8 2v20"/>
    </svg>`,

  focus: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <circle cx="12" cy="12" r="9"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>`,

  save: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
      <polyline points="17 21 17 13 7 13 7 21"/>
      <polyline points="7 3 7 8 15 8"/>
    </svg>`,

  upload: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
      <polyline points="17 8 12 3 7 8"/>
      <line x1="12" y1="3" x2="12" y2="15"/>
    </svg>`,

  printer: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <polyline points="6 9 6 2 18 2 18 9"/>
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
      <rect x="6" y="14" width="12" height="8"/>
    </svg>`,

  trash: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <polyline points="3 6 5 6 21 6"/>
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
    </svg>`,

  more: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <circle cx="12" cy="12" r="1"/>
      <circle cx="19" cy="12" r="1"/>
      <circle cx="5" cy="12" r="1"/>
    </svg>`,

  lock: (size = 14) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2"/>
      <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
    </svg>`,

  x: (size = 18) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18"/>
      <line x1="6" y1="6" x2="18" y2="18"/>
    </svg>`,

  check: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <polyline points="20 6 9 17 4 12"/>
    </svg>`,

  arrowLeft: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <line x1="19" y1="12" x2="5" y2="12"/>
      <polyline points="12 19 5 12 12 5"/>
    </svg>`,

  arrowRight: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <line x1="5" y1="12" x2="19" y2="12"/>
      <polyline points="12 5 19 12 12 19"/>
    </svg>`,

  undo: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M3 7v6h6"/>
      <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>
    </svg>`,

  redo: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M21 7v6h-6"/>
      <path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/>
    </svg>`,

  copy: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
    </svg>`,

  folder: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>
    </svg>`,

  tag: (size = 15) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/>
      <circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>
    </svg>`,

  filter: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
    </svg>`,

  download: (size = 16) => `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" class="svg-icon" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
      <polyline points="7 10 12 15 17 10"/>
      <line x1="12" y1="15" x2="12" y2="3"/>
    </svg>`
};

/**
 * Inyecta iconos SVG en elementos marcados con data-icon="nombre:tamaño".
 */
export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    const spec = el.getAttribute('data-icon');
    if (!spec) return;
    const [name, sizeStr] = spec.split(':');
    const renderer = ICONS[name];
    if (!renderer) return;
    const size = parseInt(sizeStr, 10) || 18;
    el.innerHTML = renderer(size);
  });
}
