// Хранилище содержимого файлов (PDF, DOCX, презентации…) в IndexedDB.
// Описания файлов (имя, размер, предмет) лежат в основном состоянии, а сами байты — здесь.

const DB_NAME = 'studentos-files';
const STORE = 'blobs';
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Хранилище файлов недоступно в этом браузере'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error || new Error('Не удалось открыть хранилище файлов'));
    req.onblocked = () => reject(new Error('Хранилище файлов занято другой вкладкой'));
  }).catch((e) => {
    dbPromise = null;
    throw e;
  });
  return dbPromise;
}

function run(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const store = tx.objectStore(STORE);
        const req = fn(store);
        tx.oncomplete = () => resolve(req ? req.result : undefined);
        tx.onerror = () => reject(tx.error || new Error('Ошибка хранилища файлов'));
        tx.onabort = () => reject(tx.error || new Error('Не удалось записать файл (возможно, не хватает места)'));
      }),
  );
}

export const fileBlobs = {
  put: (id, blob) => run('readwrite', (s) => s.put(blob, id)),
  get: (id) => run('readonly', (s) => s.get(id)),
  remove: (id) => run('readwrite', (s) => s.delete(id)),
  clear: () => run('readwrite', (s) => s.clear()),
};
