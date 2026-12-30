/**
 * Capa de plataforma Web / PWA para TeoNotas.
 * Provee abstracciones seguras para navegador estándar e instalación PWA (incluyendo Safari iOS).
 */

export const PlatformBridge = {
  isNative() {
    return false;
  },

  getPlatformName() {
    return 'web';
  },

  isOnline() {
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      return navigator.onLine;
    }
    return true;
  },

  async openExternalUrl(url) {
    if (!url) return { opened: false, mode: 'none', reason: 'Enlace no válido.' };

    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      const win = window.open(url, '_blank', 'noopener,noreferrer');
      return { opened: Boolean(win) || true, mode: 'web-tab', reason: null };
    }

    return { opened: false, mode: 'unsupported', reason: 'No es posible abrir enlaces externos en este entorno.' };
  },

  setStatusBarTheme(_theme, colorHex) {
    if (typeof document !== 'undefined') {
      const metaTheme = document.getElementById('meta-theme-color');
      if (metaTheme) metaTheme.setAttribute('content', colorHex);
    }
  },

  async copyText(text) {
    const clean = String(text || '');
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(clean);
      return true;
    }
    return false;
  },

  async shareText({ title, text }) {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title, text });
      return true;
    }
    return false;
  },

  printDocument() {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
      return { supported: true, reason: null };
    }
    return { supported: false, reason: 'Impresión no disponible en este entorno.' };
  },

  registerBackHandler(_handler) {
    return () => {};
  },

  minimizeApp() {},

  registerKeyboardHandlers(_callbacks = {}) {
    return () => {};
  },

  uint8ToBase64(bytes) {
    if (!(bytes instanceof Uint8Array)) return '';
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode(...slice);
    }
    if (typeof btoa === 'function') {
      return btoa(binary);
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(bytes).toString('base64');
    }
    return '';
  },

  /**
   * Descarga local del documento generado (PDF o Excel) en navegador Web / PWA.
   */
  async saveAndShareFile({ bytes, blob, filename, mimeType }) {
    const cleanName = filename || 'TeoNotas_Exportacion';

    try {
      const targetBlob = blob || (typeof Blob !== 'undefined' ? new Blob([bytes], { type: mimeType }) : null);
      if (!targetBlob || typeof URL === 'undefined' || typeof document === 'undefined') {
        return {
          ok: false,
          canceled: false,
          mode: 'unsupported',
          error: 'La descarga de archivos no está disponible en este entorno.'
        };
      }

      const objectUrl = URL.createObjectURL(targetBlob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = cleanName;
      link.rel = 'noopener noreferrer';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

      return { ok: true, canceled: false, mode: 'web-download', path: cleanName };
    } catch (err) {
      return {
        ok: false,
        canceled: false,
        mode: 'web-error',
        error: `No se pudo descargar el documento (${err?.message || 'error de navegador'}).`
      };
    }
  }
};
