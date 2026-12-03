// Capa de datos. Dos implementaciones con la misma interfaz:
//  - local: guarda en el dispositivo (localStorage). Sirve para probar sin configurar nada.
//  - cloud: Firebase Firestore. Sincroniza en tiempo real entre teléfonos y funciona sin
//           conexión (los cambios se guardan y se envían cuando vuelve la señal).
//
// Interfaz:
//   mode                          'local' | 'cloud'
//   createList(id, name, by)
//   renameList(id, name)
//   watchList(id, cb) -> unsubscribe     cb({ list, items, missing, fromCache })
//   putItem(listId, itemId, fields)      crea o actualiza (merge)
//   deleteItem(listId, itemId)
//   clearBought(listId, itemIds)

import { firebaseConfig } from './config.js';

const FB = 'https://www.gstatic.com/firebasejs/13.4.0';

export async function createStore() {
  return firebaseConfig ? cloudStore(firebaseConfig) : localStore();
}

/* ---------------------------------------------------------------- local --- */

function localStore() {
  const key = (id) => `mi.local.${id}`;
  const subs = new Map(); // listId -> Set<cb>

  const read = (id) => {
    try { return JSON.parse(localStorage.getItem(key(id))); } catch { return null; }
  };
  const snapshot = (id) => {
    const data = read(id);
    if (!data) return { list: null, items: [], missing: true, fromCache: false };
    return { list: data.list, items: Object.values(data.items), missing: false, fromCache: false };
  };
  const emit = (id) => subs.get(id)?.forEach((cb) => cb(snapshot(id)));
  const write = (id, fn) => {
    const data = read(id);
    if (!data) return;
    fn(data);
    localStorage.setItem(key(id), JSON.stringify(data));
    emit(id);
  };

  // Otras pestañas del mismo navegador.
  window.addEventListener('storage', (e) => {
    if (e.key?.startsWith('mi.local.')) emit(e.key.slice('mi.local.'.length));
  });

  return {
    mode: 'local',
    async createList(id, name, by) {
      const now = Date.now();
      localStorage.setItem(key(id), JSON.stringify({
        list: { id, name, type: 'shopping', createdBy: by, createdAt: now, updatedAt: now },
        items: {},
      }));
      emit(id);
    },
    async renameList(id, name) {
      write(id, (d) => { d.list.name = name; d.list.updatedAt = Date.now(); });
    },
    watchList(id, cb) {
      if (!subs.has(id)) subs.set(id, new Set());
      subs.get(id).add(cb);
      queueMicrotask(() => cb(snapshot(id)));
      return () => subs.get(id)?.delete(cb);
    },
    async putItem(listId, itemId, fields) {
      write(listId, (d) => {
        d.items[itemId] = { ...(d.items[itemId] || {}), ...fields, id: itemId, updatedAt: Date.now() };
      });
    },
    async deleteItem(listId, itemId) {
      write(listId, (d) => { delete d.items[itemId]; });
    },
    async clearBought(listId, ids) {
      write(listId, (d) => ids.forEach((i) => delete d.items[i]));
    },
  };
}

/* ---------------------------------------------------------------- cloud --- */

async function cloudStore(config) {
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import(`${FB}/firebase-app.js`),
    import(`${FB}/firebase-auth.js`),
    import(`${FB}/firebase-firestore.js`),
  ]);
  const { getAuth, signInAnonymously, onAuthStateChanged } = auth;
  const {
    initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
    doc, collection, setDoc, deleteDoc, onSnapshot, writeBatch,
  } = fs;

  const app = initializeApp(config);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });

  // Sesión anónima: cada teléfono obtiene un usuario sin pedir correo ni contraseña.
  const a = getAuth(app);
  await new Promise((resolve, reject) => {
    const stop = onAuthStateChanged(a, (user) => {
      if (user) { stop(); resolve(user); }
    });
    if (!a.currentUser) signInAnonymously(a).catch((err) => { stop(); reject(err); });
  });

  const listRef = (id) => doc(db, 'lists', id);
  const itemRef = (listId, itemId) => doc(db, 'lists', listId, 'items', itemId);
  const itemsCol = (listId) => collection(db, 'lists', listId, 'items');

  // Sin conexión, las promesas de escritura no se resuelven hasta que vuelve la señal,
  // pero el cambio ya se ve en la app. Por eso no se esperan.
  const fire = (p) => { p.catch((err) => console.error('Error al guardar', err)); };

  return {
    mode: 'cloud',
    async createList(id, name, by) {
      const now = Date.now();
      fire(setDoc(listRef(id), { name, type: 'shopping', createdBy: by, createdAt: now, updatedAt: now }));
    },
    async renameList(id, name) {
      fire(setDoc(listRef(id), { name, updatedAt: Date.now() }, { merge: true }));
    },
    watchList(id, cb) {
      let list, items, listFromCache = true, itemsFromCache = true;
      const out = () => {
        if (list === undefined || items === undefined) return;
        cb({
          list,
          items,
          missing: list === null && !listFromCache,
          fromCache: listFromCache || itemsFromCache,
        });
      };
      const onErr = (err) => {
        console.error(err);
        if (err.code === 'permission-denied') cb({ list: null, items: [], missing: true, fromCache: false });
      };
      const u1 = onSnapshot(listRef(id), { includeMetadataChanges: true }, (s) => {
        list = s.exists() ? { id: s.id, ...s.data() } : null;
        listFromCache = s.metadata.fromCache;
        out();
      }, onErr);
      const u2 = onSnapshot(itemsCol(id), { includeMetadataChanges: true }, (s) => {
        items = s.docs.map((d) => ({ id: d.id, ...d.data() }));
        itemsFromCache = s.metadata.fromCache;
        out();
      }, onErr);
      return () => { u1(); u2(); };
    },
    async putItem(listId, itemId, fields) {
      fire(setDoc(itemRef(listId, itemId), { ...fields, updatedAt: Date.now() }, { merge: true }));
    },
    async deleteItem(listId, itemId) {
      fire(deleteDoc(itemRef(listId, itemId)));
    },
    async clearBought(listId, ids) {
      for (let i = 0; i < ids.length; i += 400) {
        const batch = writeBatch(db);
        ids.slice(i, i + 400).forEach((itemId) => batch.delete(itemRef(listId, itemId)));
        fire(batch.commit());
      }
    },
  };
}
