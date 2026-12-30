/**
 * Utilidades de sanitización, texto plano, formato de fechas y generación de IDs únicos.
 */

const ENTITY_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#039;'
};

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>"']/g, (ch) => ENTITY_MAP[ch]);
}

const ALLOWED_RICH_TAGS = new Set([
  'p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 'ul', 'ol', 'li', 'h2', 'h3', 'blockquote', 'span'
]);

const STRIP_WITH_CONTENT_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'noscript', 'template'
]);

/**
 * Sanitiza HTML enriquecido del editor eliminando scripts, manejadores de eventos y etiquetas inseguras.
 */
export function sanitizeRichHtml(html) {
  if (!html) return '';
  const raw = String(html);

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const template = document.createElement('template');
    template.innerHTML = raw;

    const cleanNode = (node) => {
      const children = Array.from(node.childNodes);
      for (const child of children) {
        if (child.nodeType === 3) continue; // Text node
        if (child.nodeType !== 1) {
          child.remove();
          continue;
        }
        const tag = child.tagName.toLowerCase();
        if (STRIP_WITH_CONTENT_TAGS.has(tag)) {
          child.remove();
          continue;
        }
        cleanNode(child);
        if (!ALLOWED_RICH_TAGS.has(tag)) {
          const frag = document.createDocumentFragment();
          while (child.firstChild) frag.appendChild(child.firstChild);
          child.replaceWith(frag);
          continue;
        }
        // Conservar únicamente atributos seguros (class y data-ref / data-book-id / etc. para Fase 5)
        for (const attr of Array.from(child.attributes)) {
          const name = attr.name.toLowerCase();
          const isSafeData = /^data-[a-z0-9-]+$/.test(name);
          if (name !== 'class' && !isSafeData) {
            child.removeAttribute(attr.name);
          }
        }
      }
    };

    cleanNode(template.content);
    return template.innerHTML;
  }

  // Fallback seguro sin DOM (entornos Node / SSR)
  let cleaned = raw.replace(/<\s*(script|style|iframe|object|embed|svg)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
  cleaned = cleaned.replace(/<\/?([a-z0-9-]+)([^>]*)>/gi, (full, tagName, attrs) => {
    const tag = tagName.toLowerCase();
    if (!ALLOWED_RICH_TAGS.has(tag)) return '';
    if (full.startsWith('</')) return `</${tag}>`;
    if (tag === 'br') return '<br>';
    const safeAttrs = [];
    const attrMatches = attrs.matchAll(/\s(class|data-[a-z0-9-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi);
    for (const m of attrMatches) {
      const val = (m[2] ?? m[3] ?? '').replace(/["'<>]/g, '');
      safeAttrs.push(`${m[1].toLowerCase()}="${val}"`);
    }
    return safeAttrs.length > 0 ? `<${tag} ${safeAttrs.join(' ')}>` : `<${tag}>`;
  });
  return cleaned;
}

export function stripHtml(html) {
  if (!html) return '';
  return String(html)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function generateNoteId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `note_${crypto.randomUUID()}`;
  }
  return `note_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getLocalDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatShortDate(dateValue) {
  if (!dateValue) return 'Sin fecha';
  try {
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(dateValue)
      ? new Date(`${dateValue}T12:00:00`)
      : new Date(dateValue);
    if (Number.isNaN(parsed.getTime())) return String(dateValue);
    return new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(parsed);
  } catch {
    return String(dateValue);
  }
}

export function formatRelativeDateTime(isoString) {
  if (!isoString) return 'Reciente';
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return 'Reciente';

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);

    if (diffMin < 1) return 'Hace un momento';
    if (diffMin < 60) return `Hace ${diffMin} min`;

    const sameDay =
      date.getDate() === now.getDate() &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear();

    const timeStr = new Intl.DateTimeFormat('es-ES', {
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);

    if (sameDay) return `Hoy, ${timeStr}`;

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      date.getDate() === yesterday.getDate() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getFullYear() === yesterday.getFullYear();

    if (isYesterday) return `Ayer, ${timeStr}`;

    return new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  } catch {
    return 'Reciente';
  }
}
