/**
 * Componentes de interacción reutilizables: Toast, Modales, Dropdowns e Indicador de guardado.
 */

import { ICONS } from './icons.js';

export class ToastManager {
  constructor(containerId = 'toast-container') {
    this.container = document.getElementById(containerId);
  }

  show(message, tone = 'default') {
    if (!this.container || !message) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    if (tone === 'accent') toast.setAttribute('data-tone', 'accent');

    const icon = document.createElement('span');
    icon.innerHTML = ICONS.check(15);

    const text = document.createElement('span');
    text.textContent = message;

    toast.appendChild(icon);
    toast.appendChild(text);
    this.container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
      toast.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
      setTimeout(() => toast.remove(), 180);
    }, 2400);
  }
}

export class ModalManager {
  constructor() {
    this.bindGlobalClose();
  }

  open(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.remove('hidden');
    const firstInput = el.querySelector('input, select, textarea');
    if (firstInput) {
      setTimeout(() => firstInput.focus(), 60);
    }
  }

  close(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.add('hidden');
  }

  closeAll() {
    document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach((el) => {
      el.classList.add('hidden');
    });
  }

  confirm({
    title = 'Confirmar acción',
    subtitle = 'TeoNotas 2.0',
    message = '¿Deseas continuar con esta acción?',
    confirmLabel = 'Confirmar',
    onConfirm
  }) {
    const modal = document.getElementById('modal-confirm');
    if (!modal) {
      onConfirm?.();
      return;
    }

    const titleEl = document.getElementById('modal-confirm-title');
    const subEl = document.getElementById('modal-confirm-subtitle');
    const msgEl = document.getElementById('modal-confirm-message');
    const acceptBtn = document.getElementById('btn-confirm-accept');

    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = subtitle;
    if (msgEl) msgEl.textContent = message;

    if (acceptBtn) {
      acceptBtn.textContent = confirmLabel;
      const freshBtn = acceptBtn.cloneNode(true);
      acceptBtn.replaceWith(freshBtn);
      freshBtn.addEventListener('click', () => {
        this.close('modal-confirm');
        onConfirm?.();
      });
    }

    this.open('modal-confirm');
  }

  bindGlobalClose() {
    document.addEventListener('click', (e) => {
      const closeTarget = e.target.closest('[data-modal-close]');
      if (closeTarget) {
        this.close(closeTarget.getAttribute('data-modal-close'));
        return;
      }
      if (e.target.classList.contains('modal-backdrop')) {
        e.target.classList.add('hidden');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeAll();
      }
    });
  }
}

export class DropdownManager {
  constructor() {
    this.bindEvents();
  }

  closeAll(except = null) {
    document.querySelectorAll('.dropdown.is-open').forEach((dd) => {
      if (except && dd === except) return;
      dd.classList.remove('is-open');
      dd.querySelector('.dropdown-trigger')?.setAttribute('aria-expanded', 'false');
    });
  }

  bindEvents() {
    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('.dropdown-trigger');
      if (trigger) {
        e.stopPropagation();
        const dd = trigger.closest('.dropdown');
        if (!dd) return;
        const willOpen = !dd.classList.contains('is-open');
        this.closeAll(dd);
        dd.classList.toggle('is-open', willOpen);
        trigger.setAttribute('aria-expanded', String(willOpen));
        return;
      }

      if (!e.target.closest('.dropdown-menu')) {
        this.closeAll();
      }
    });
  }
}

export class SaveIndicator {
  constructor(containerId = 'editor-save-indicator', labelId = 'editor-save-label') {
    this.el = document.getElementById(containerId);
    this.labelEl = document.getElementById(labelId);
  }

  setState(state, text) {
    if (!this.el || !this.labelEl) return;
    this.el.setAttribute('data-state', state);
    this.labelEl.textContent = text;
  }
}
