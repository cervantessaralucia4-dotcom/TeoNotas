/**
 * Estado visual y preferencias de interfaz de TeoNotas 2.0 (Fase 2).
 * No inventa notas ni perfiles ficticios del usuario.
 */

const PREFS_KEY = 'teonotas_v2_ui_prefs';
const USER_NAME_KEY = 'teonotas_user_name_v1';

const DEFAULT_PREFS = {
  theme: 'light',
  fontFamily: 'merriweather',
  fontSize: 17,
  autoSaveVisual: true,
  autoFocus: false,
  bibleEdition: 'nwt'
};

let boundStorageEngine = null;

export const UIState = {
  bindStorageEngine(engine) {
    boundStorageEngine = engine || null;
  },

  loadPrefs() {
    try {
      const dbPrefs = boundStorageEngine?.getSetting('ui_prefs', null);
      if (dbPrefs && typeof dbPrefs === 'object') {
        return {
          theme: ['light', 'dark', 'sepia'].includes(dbPrefs.theme) ? dbPrefs.theme : DEFAULT_PREFS.theme,
          fontFamily: ['merriweather', 'inter', 'roboto'].includes(dbPrefs.fontFamily) ? dbPrefs.fontFamily : DEFAULT_PREFS.fontFamily,
          fontSize: Number.isFinite(dbPrefs.fontSize) ? Math.min(24, Math.max(13, dbPrefs.fontSize)) : DEFAULT_PREFS.fontSize,
          autoSaveVisual: typeof dbPrefs.autoSaveVisual === 'boolean' ? dbPrefs.autoSaveVisual : DEFAULT_PREFS.autoSaveVisual,
          autoFocus: typeof dbPrefs.autoFocus === 'boolean' ? dbPrefs.autoFocus : DEFAULT_PREFS.autoFocus,
          bibleEdition: ['nwt', 'nwtsty'].includes(dbPrefs.bibleEdition) ? dbPrefs.bibleEdition : DEFAULT_PREFS.bibleEdition
        };
      }

      if (typeof localStorage === 'undefined') return { ...DEFAULT_PREFS };
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const parsed = JSON.parse(raw);
      return {
        theme: ['light', 'dark', 'sepia'].includes(parsed.theme) ? parsed.theme : DEFAULT_PREFS.theme,
        fontFamily: ['merriweather', 'inter', 'roboto'].includes(parsed.fontFamily) ? parsed.fontFamily : DEFAULT_PREFS.fontFamily,
        fontSize: Number.isFinite(parsed.fontSize) ? Math.min(24, Math.max(13, parsed.fontSize)) : DEFAULT_PREFS.fontSize,
        autoSaveVisual: typeof parsed.autoSaveVisual === 'boolean' ? parsed.autoSaveVisual : DEFAULT_PREFS.autoSaveVisual,
        autoFocus: typeof parsed.autoFocus === 'boolean' ? parsed.autoFocus : DEFAULT_PREFS.autoFocus,
        bibleEdition: ['nwt', 'nwtsty'].includes(parsed.bibleEdition) ? parsed.bibleEdition : DEFAULT_PREFS.bibleEdition
      };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  },

  savePrefs(prefs) {
    if (boundStorageEngine) {
      boundStorageEngine.setSetting('ui_prefs', prefs);
    }
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Silencioso en caso de almacenamiento restringido
    }
  },

  getUserName() {
    try {
      const dbName = boundStorageEngine?.getSetting('user_name', null);
      if (typeof dbName === 'string') return dbName.trim();
      if (typeof localStorage === 'undefined') return '';
      return (localStorage.getItem(USER_NAME_KEY) || '').trim();
    } catch {
      return '';
    }
  },

  saveUserName(name) {
    const clean = (name || '').trim();
    if (boundStorageEngine) {
      boundStorageEngine.setSetting('user_name', clean);
    }
    try {
      if (typeof localStorage === 'undefined') return clean;
      if (clean) {
        localStorage.setItem(USER_NAME_KEY, clean);
      } else {
        localStorage.removeItem(USER_NAME_KEY);
      }
    } catch {
      // Silencioso en caso de almacenamiento restringido
    }
    return clean;
  }
};
