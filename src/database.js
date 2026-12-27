const DB_NAME = "geld-local";
const DB_VERSION = 1;
const STORES = {
  documents: "documents",
  notes: "notes",
};

let connection;

function openDatabase() {
  if (connection) return connection;

  connection = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB is unavailable in this browser."));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.documents)) {
        db.createObjectStore(STORES.documents, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.notes)) {
        db.createObjectStore(STORES.notes, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local storage."));
    request.onblocked = () => reject(new Error("GELD storage upgrade is blocked by another tab."));
  });

  connection.catch(() => {
    connection = undefined;
  });
  return connection;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local storage operation failed."));
  });
}

async function storeRequest(storeName, operation) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readwrite");
  const request = operation(transaction.objectStore(storeName));
  const result = await requestResult(request);
  await new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not save local data."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Local data transaction was aborted."));
  });
  return result;
}

async function readAll(storeName) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readonly");
  return requestResult(transaction.objectStore(storeName).getAll());
}

export const database = {
  listDocuments: () => readAll(STORES.documents),
  getDocument: async (id) => {
    const db = await openDatabase();
    const tx = db.transaction(STORES.documents, "readonly");
    return requestResult(tx.objectStore(STORES.documents).get(id));
  },
  saveDocument: (document) => storeRequest(STORES.documents, (store) => store.put(document)),
  deleteDocument: (id) => storeRequest(STORES.documents, (store) => store.delete(id)),
  listNotes: () => readAll(STORES.notes),
  saveNote: (note) => storeRequest(STORES.notes, (store) => store.put(note)),
  deleteNote: (id) => storeRequest(STORES.notes, (store) => store.delete(id)),
  clearAll: async () => {
    const db = await openDatabase();
    const tx = db.transaction([STORES.documents, STORES.notes], "readwrite");
    tx.objectStore(STORES.documents).clear();
    tx.objectStore(STORES.notes).clear();
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error ?? new Error("Could not clear local data."));
      tx.onabort = () => reject(tx.error ?? new Error("Clearing local data was aborted."));
    });
  },
};
