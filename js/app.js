/**
 * Punto de entrada de TeoNotas 2.0 (Fase 8 — Persistencia avanzada, IndexedDB/SQLite y Offline).
 */

import { BibleHistoryRepository } from './bible/bible-history.js';
import { CollectionsRepository } from './core/collections-repository.js';
import { EventBus } from './core/event-bus.js';
import { LocalStorageAdapter, NotesRepository, RelationalNotesAdapter } from './core/notes-repository.js';
import { PlatformBridge } from './core/platform.js';
import { MigrationService } from './core/storage/migration-service.js';
import { StorageEngine } from './core/storage/storage-engine.js';
import { ThemeViewportController } from './core/theme-viewport.js';
import { UIState } from './core/ui-state.js';
import { ToastManager, ModalManager, DropdownManager, SaveIndicator } from './ui/components.js';
import { hydrateIcons } from './ui/icons.js';
import { ViewsController } from './ui/views.js';

function registerOfflineServiceWorker() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (PlatformBridge.isNative()) return;
  if (!('serviceWorker' in navigator)) return;
  if (!/^https?:$/i.test(window.location.protocol)) return;

  navigator.serviceWorker.register('./sw.js').catch(() => {
    // Registro silencioso; la app sigue funcionando localmente sin bloquear el arranque
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  hydrateIcons();

  const eventBus = new EventBus();
  const webStorage = typeof localStorage !== 'undefined' ? localStorage : null;
  const storageEngine = new StorageEngine({ localStorageRef: webStorage, eventBus });
  const migrationService = new MigrationService({ storageEngine, localStorageRef: webStorage, eventBus });

  const toast = new ToastManager();
  const modals = new ModalManager();
  new DropdownManager();
  const saveIndicator = new SaveIndicator();

  let migrationResult = { status: 'skipped-fallback', migrated: false, error: null };
  let notesAdapter = null;

  if (storageEngine.hasPersistentDatabase()) {
    migrationResult = await migrationService.migrateIfNeeded();
    if (migrationResult.status !== 'error') {
      notesAdapter = new RelationalNotesAdapter(storageEngine);
      UIState.bindStorageEngine(storageEngine);
    }
  }

  const useRelational = Boolean(notesAdapter);
  const notesRepo = new NotesRepository(
    useRelational ? notesAdapter : new LocalStorageAdapter(undefined, webStorage),
    eventBus
  );
  const collectionsRepo = new CollectionsRepository(useRelational ? storageEngine : webStorage, eventBus);
  const bibleHistoryRepo = new BibleHistoryRepository(useRelational ? storageEngine : webStorage, eventBus);

  const prefs = UIState.loadPrefs();
  const themeController = new ThemeViewportController(prefs, (updatedPrefs) => {
    UIState.savePrefs(updatedPrefs);
  });
  themeController.init();

  const views = new ViewsController({
    uiState: UIState,
    notesRepo,
    collectionsRepo,
    bibleHistoryRepo,
    storageEngine: useRelational ? storageEngine : null,
    eventBus,
    themeController,
    toast,
    modals,
    saveIndicator
  });
  views.init();

  if (migrationResult.status === 'completed' && migrationResult.migrated) {
    toast.show('Almacenamiento actualizado sin pérdida de datos');
  } else if (migrationResult.status === 'error') {
    toast.show('Se mantuvo el respaldo anterior para proteger tus notas', 'accent');
  }

  window.addEventListener('pagehide', () => {
    views.editor.flush();
    storageEngine.flushPendingWrites();
  });

  registerOfflineServiceWorker();

  window.teonotasV2 = {
    views,
    notesRepo,
    collectionsRepo,
    bibleHistoryRepo,
    storageEngine,
    migrationService,
    eventBus,
    themeController,
    toast,
    modals
  };
});
