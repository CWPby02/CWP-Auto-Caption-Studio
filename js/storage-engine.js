/* CWP Auto Caption Studio — local video storage (IndexedDB) */
(() => {
  const DB_NAME = "cwp-caption-studio-media";
  const STORE = "videos";
  const VERSION = 1;
  let databasePromise;

  function openDatabase() {
    if (!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB is not available in this browser."));
    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error("Could not open local video storage."));
        request.onblocked = () => reject(new Error("Local storage is busy. Close other studio tabs and try again."));
      });
    }
    return databasePromise;
  }

  async function transaction(mode, operation) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let result;
      try { result = operation(store); }
      catch (error) { reject(error); return; }
      tx.oncomplete = () => resolve(result?.result);
      tx.onerror = () => reject(tx.error || new Error("Local video storage failed."));
      tx.onabort = () => reject(tx.error || new Error("Local video storage was interrupted."));
    });
  }

  window.CWPMediaStorage = {
    save(id, file) {
      return transaction("readwrite", store => store.put({
        id, blob: file, name: file.name, type: file.type, size: file.size, savedAt: new Date().toISOString()
      }));
    },
    get(id) {
      return transaction("readonly", store => store.get(id));
    },
    remove(id) {
      return transaction("readwrite", store => store.delete(id));
    },
    clear() {
      return transaction("readwrite", store => store.clear());
    }
  };
})();
