/* خزينة الشركاء v2 — طبقة IndexedDB: قيود ذرّية ثنائية الجانب */
'use strict';
const DB_NAME = 'khazina-v2', DB_VER = 2;
let _db = null;
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = e => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      if (!d.objectStoreNames.contains('accounts')) d.createObjectStore('accounts', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('partners')) d.createObjectStore('partners', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('txns')) d.createObjectStore('txns', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('pending')) d.createObjectStore('pending', { keyPath: 'id' });
    };
    r.onsuccess = e => { _db = e.target.result; res(_db); };
    r.onerror = () => rej(r.error);
  });
}
function tx(stores, mode, fn) {
  return new Promise((res, rej) => {
    const t = _db.transaction(stores, mode);
    const out = fn(t);
    t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('aborted'));
  });
}
const dbAll = s => tx([s], 'readonly', t => new Promise((res, rej) => {
  const r = t.objectStore(s).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
const dbGet = (s, k) => tx([s], 'readonly', t => new Promise((res, rej) => {
  const r = t.objectStore(s).get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
const dbPut = (s, v) => tx([s], 'readwrite', t => { t.objectStore(s).put(v); });
const dbDel = (s, k) => tx([s], 'readwrite', t => { t.objectStore(s).delete(k); });
/* كتابة ذرّية متعددة المخازن (القيد الثنائي: نجاح الكل أو لا شيء) */
const dbAtomic = (stores, fn) => tx(stores, 'readwrite', fn);
const kvGet = k => dbGet('kv', k);
const kvSet = (k, v) => tx(['kv'], 'readwrite', t => { t.objectStore('kv').put(v, k); });
async function dbDump() {
  return {
    schema: 2, exportedAt: new Date().toISOString(),
    accounts: await dbAll('accounts'), partners: await dbAll('partners'),
    txns: await dbAll('txns'), pending: await dbAll('pending'), meta: (await kvGet('meta')) || null
  };
}
async function dbRestore(dump) {
  if (!dump || dump.schema !== 2 || !Array.isArray(dump.txns)) throw new Error('نسخة غير صالحة');
  await dbAtomic(['kv', 'accounts', 'partners', 'txns', 'pending'], t => {
    t.objectStore('accounts').clear(); t.objectStore('partners').clear();
    t.objectStore('txns').clear(); t.objectStore('kv').clear(); t.objectStore('pending').clear();
    dump.accounts.forEach(a => t.objectStore('accounts').put(a));
    dump.partners.forEach(p => t.objectStore('partners').put(p));
    dump.txns.forEach(x => t.objectStore('txns').put(x));
    (dump.pending || []).forEach(x => t.objectStore('pending').put(x));
    if (dump.meta) t.objectStore('kv').put(dump.meta, 'meta');
  });
}
