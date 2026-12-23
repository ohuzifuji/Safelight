// ユーザーのデータはすべて端末内のIndexedDBに置く
let db;
const open = () => db ??= new Promise((ok, ng) => {
  const r = indexedDB.open('photoapp', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('quests', { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error);
});
async function run(store, mode, fn) {
  const tx = (await open()).transaction(store, mode), req = fn(tx.objectStore(store));
  return new Promise((ok, ng) => { tx.oncomplete = () => ok(req.result); tx.onabort = tx.onerror = () => ng(tx.error); });
}
export const getKV = k => run('kv', 'readonly', s => s.get(k));
export const setKV = (k, v) => run('kv', 'readwrite', s => s.put(v, k));
export const allQuests = async () => (await run('quests', 'readonly', s => s.getAll())).sort((a, b) => a.accepted - b.accepted);
export const getQuest = id => run('quests', 'readonly', s => s.get(id));
export const putQuest = q => run('quests', 'readwrite', s => s.put(q));
export const delQuest = id => run('quests', 'readwrite', s => s.delete(id));
