/**
 * Controlador de temas visuales, tipografía, modo enfoque y viewport móvil.
 */

import { PlatformBridge } from './platform.js';

const THEME_META_COLORS = {
  light: '#F7F8FA',
  dark: '#111827',
  sepia: '#F2E8D5'
};

export class ThemeViewportController {
  constructor(prefs, onUpdate) {
    this.prefs = prefs;
    this.onUpdate = onUpdate;
    this.focusMode = false;
  }

  init() {
    this.applyTheme(this.prefs.theme, false);
    this.applyFontFamily(this.prefs.fontFamily, false);
    this.applyFontSize(this.prefs.fontSize, false);
    this.bindMobileViewport();
  }

  applyTheme(theme, notify = true) {
    const safeTheme = ['light', 'dark', 'sepia'].includes(theme) ? theme : 'light';
    this.prefs.theme = safeTheme;
    document.documentElement.setAttribute('data-theme', safeTheme);

    PlatformBridge.setStatusBarTheme(safeTheme, THEME_META_COLORS[safeTheme]);

    document.querySelectorAll('[data-theme-select]').forEach((btn) => {
      const isMatch = btn.getAttribute('data-theme-select') === safeTheme;
      btn.classList.toggle('is-active', isMatch);
      if (btn.hasAttribute('aria-pressed')) {
        btn.setAttribute('aria-pressed', String(isMatch));
      }
    });

    if (notify) this.onUpdate(this.prefs);
  }

  applyFontFamily(family, notify = true) {
    const safeFamily = ['merriweather', 'inter', 'roboto'].includes(family) ? family : 'merriweather';
    this.prefs.fontFamily = safeFamily;
    document.body.classList.remove('reading-font-merriweather', 'reading-font-inter', 'reading-font-roboto');
    document.body.classList.add(`reading-font-${safeFamily}`);

    const selectEl = document.getElementById('settings-font-family');
    if (selectEl && selectEl.value !== safeFamily) {
      selectEl.value = safeFamily;
    }

    if (notify) this.onUpdate(this.prefs);
  }

  applyFontSize(size, notify = true) {
    const clamped = Math.min(24, Math.max(13, parseInt(size, 10) || 17));
    this.prefs.fontSize = clamped;
    document.documentElement.style.setProperty('--font-size-note', `${clamped}px`);

    const labelEl = document.getElementById('settings-font-size-label');
    if (labelEl) {
      labelEl.textContent = `${clamped} px`;
    }

    if (notify) this.onUpdate(this.prefs);
  }

  setFocusMode(enabled) {
    this.focusMode = Boolean(enabled);
    document.body.classList.toggle('focus-mode', this.focusMode);

    const focusBtn = document.getElementById('btn-toggle-focus');
    if (focusBtn) {
      focusBtn.setAttribute('aria-pressed', String(this.focusMode));
      focusBtn.classList.toggle('btn-primary', this.focusMode);
      focusBtn.classList.toggle('btn-secondary', !this.focusMode);
    }
  }

  toggleFocusMode() {
    this.setFocusMode(!this.focusMode);
    return this.focusMode;
  }

  bindMobileViewport() {
    let baseHeight = window.innerHeight;

    const syncViewport = () => {
      const vv = window.visualViewport;
      const currentH = vv ? vv.height : window.innerHeight;
      const offsetTop = vv ? vv.offsetTop : 0;
      if (window.innerHeight > baseHeight) baseHeight = window.innerHeight;

      document.documentElement.style.setProperty('--vv-height', `${currentH}px`);
      document.documentElement.style.setProperty('--vv-offset-top', `${offsetTop}px`);

      const isMobile = window.innerWidth <= 768;
      const active = document.activeElement;
      const isTextInput = Boolean(
        active && (active.isContentEditable || ['INPUT', 'TEXTAREA'].includes(active.tagName))
      );
      const shrunk = baseHeight - currentH > 140;
      document.body.classList.toggle('keyboard-open', isMobile && (shrunk || isTextInput));
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncViewport);
      window.visualViewport.addEventListener('scroll', syncViewport);
    }
    window.addEventListener('resize', syncViewport);
    document.addEventListener('focusin', syncViewport);
    document.addEventListener('focusout', () => setTimeout(syncViewport, 120));

    PlatformBridge.registerKeyboardHandlers({
      onShow: () => {
        document.body.classList.add('keyboard-open');
        const active = document.activeElement;
        if (active && typeof active.scrollIntoView === 'function') {
          setTimeout(() => {
            active.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }, 80);
        }
      },
      onHide: () => {
        setTimeout(syncViewport, 60);
      }
    });
  }
}
