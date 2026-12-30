/**
 * Driver IndexedDB para entorno Web / PWA (TeoNotas 2.0 — Fase 8).
 * Gestiona creación de stores/índices y transacciones ACID reales en navegador.
 */

import { DB_NAME, DB_VERSION, IDB_STORES_SPEC } from './database-schema.js';

function promisifyRequest(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Error en operación de IndexedDB.'));
  });
}

function promisifyTransaction(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('La transacción de IndexedDB falló.'));
    tx.onabort = () => reject(tx.error || new Error('La transacción de IndexedDB fue abortada.'));
  });
}

export class IndexedDBDriver {
  constructor({ dbName = DB_NAME, version = DB_VERSION, idbFactory = typeof indexedDB !== 'undefined' ? indexedDB : null } = {}) {
    this.dbName = dbName;
    this.version = version;
    this.idbFactory = idbFactory;
    this.db = null;
    this.engineName = 'IndexedDB';
  }

  isSupported() {
    return Boolean(this.idbFactory && typeof this.idbFactory.open === 'function');
  }

  async open() {
    if (this.db) return this.db;
    if (!this.isSupported()) {
      throw new Error('IndexedDB no está disponible en este entorno.');
    }

    this.db = await new Promise((resolve, reject) => {
      const req = this.idbFactory.open(this.dbName, this.version);

      req.onupgradeneeded = (event) => {
        const database = event.target.result;
        const tx = event.target.transaction;

        IDB_STORES_SPEC.forEach((spec) => {
          let store;
          if (!database.objectStoreNames.contains(spec.name)) {
            store = database.createObjectStore(spec.name, { keyPath: spec.keyPath });
          } else {
            store = tx.objectStore(spec.name);
          }

          (spec.indexes || []).forEach((idx) => {
            if (!store.indexNames.contains(idx.name)) {
              store.createIndex(idx.name, idx.keyPath, { unique: Boolean(idx.unique) });
            }
          });
        });
      };

      req.onsuccess = () => {
        const database = req.result;
        database.onversionchange = () => {
          database.close();
          this.db = null;
        };
        resolve(database);
      };

      req.onerror = () => reject(req.error || new Error('No se pudo abrir la base de datos IndexedDB.'));
      req.onblocked = () => reject(new Error('La base de datos está bloqueada por otra pestaña abierta.'));
    });

    return this.db;
  }

  async getAll(storeName) {
    const db = await this.open();
    const tx = db.transaction([storeName], 'readonly');
    const txDone = promisifyTransaction(tx);
    const store = tx.objectStore(storeName);
    const items = await promisifyRequest(store.getAll());
    await txDone;
    return Array.isArray(items) ? items : [];
  }

  async getByKey(storeName, key) {
    const db = await this.open();
    const tx = db.transaction([storeName], 'readonly');
    const txDone = promisifyTransaction(tx);
    const store = tx.objectStore(storeName);
    const result = await promisifyRequest(store.get(key));
    await txDone;
    return result || null;
  }

  async putMany(storeName, records = []) {
    if (!Array.isArray(records) || records.length === 0) return;
    const db = await this.open();
    const tx = db.transaction([storeName], 'readwrite');
    const txDone = promisifyTransaction(tx);
    const store = tx.objectStore(storeName);
    records.forEach((rec) => {
      store.put(rec);
    });
    await txDone;
  }

  async replaceStore(storeName, records = []) {
    const db = await this.open();
    const tx = db.transaction([storeName], 'readwrite');
    const txDone = promisifyTransaction(tx);
    const store = tx.objectStore(storeName);
    store.clear();
    records.forEach((rec) => {
      store.put(rec);
    });
    await txDone;
  }

  async deleteByKey(storeName, key) {
    const db = await this.open();
    const tx = db.transaction([storeName], 'readwrite');
    const txDone = promisifyTransaction(tx);
    const store = tx.objectStore(storeName);
    store.delete(key);
    await txDone;
  }

  async count(storeName) {
    const db = await this.open();
    const tx = db.transaction([storeName], 'readonly');
    const txDone = promisifyTransaction(tx);
    const store = tx.objectStore(storeName);
    const total = await promisifyRequest(store.count());
    await txDone;
    return Number(total) || 0;
  }

  /**
   * Ejecuta un conjunto de reemplazos de stores dentro de una única transacción ACID.
   * Si ocurre un error en cualquier store, todos los cambios se revierten automáticamente.
   */
  async writeAllRelationalSnapshot(snapshot, { replaceExisting = false } = {}) {
    const storeNames = Object.keys(snapshot).filter((name) =>
      IDB_STORES_SPEC.some((s) => s.name === name)
    );
    if (storeNames.length === 0) return;

    const db = await this.open();
    const tx = db.transaction(storeNames, 'readwrite');
    const txDone = promisifyTransaction(tx);

    try {
      storeNames.forEach((storeName) => {
        const store = tx.objectStore(storeName);
        if (replaceExisting) {
          store.clear();
        }
        const rows = Array.isArray(snapshot[storeName]) ? snapshot[storeName] : [];
        rows.forEach((row) => {
          store.put(row);
        });
      });
      await txDone;
    } catch (err) {
      txDone.catch(() => {});
      try {
        tx.abort();
      } catch {
        // Ignorar si ya fue abortada
      }
      throw err;
    }
  }

  async getEstimatedBytes() {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        if (Number.isFinite(estimate?.usage)) {
          return estimate.usage;
        }
      } catch {
        // Fallback manual por conteo JSON
      }
    }

    try {
      const notes = await this.getAll('notes');
      return JSON.stringify(notes).length * 2;
    } catch {
      return 0;
    }
  }

  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}
