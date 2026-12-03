// Capa de datos. Dos implementaciones con la misma interfaz:
//  - local: guarda en el dispositivo (localStorage). Sirve para probar sin configurar nada.
//  - cloud: Firebase Firestore. Sincroniza en tiempo real entre teléfonos y funciona sin
//           conexión (los cambios se guardan y se envían cuando vuelve la señal).
//
// Interfaz:
//   mode, uid
//   createList(id, name, myName, type)   type: 'shopping' | 'expenses'
//   renameList(id, name)
//   watchList(id, cb) -> unsubscribe
//       cb({ list, items, expenses, members, missing, denied, fromCache })
//   putItem(listId, itemId, fields)      crea o actualiza (merge)
//   deleteItem(listId, itemId)
//   clearBought(listId, itemIds)
//   putExpense(listId, expenseId, fields) / deleteExpense(listId, expenseId)
//   join(listId, inviteCode, myName)     unirse con el código del enlace (requiere conexión)
//   leave(listId)                        salir (no el creador)
//   removeMember(listId, uid)            quitar a alguien y cambiar el enlace (solo creador)
//   resetInvite(listId)                  cambiar el enlace (solo creador)
//   deleteList(listId, { items, expenses, members })   eliminar para todos (solo creador; ids)
//   setMyName(listId, name)

import { firebaseConfig, emulator } from './config.js';

const FB = 'https://www.gstatic.com/firebasejs/13.4.0';

export const newId = (bytes = 12) => Array.from(
  crypto.getRandomValues(new Uint8Array(bytes)),
  (b) => b.toString(36).padStart(2, '0'),
).join('').slice(0, bytes * 2);

export async function createStore() {
  return firebaseConfig ? cloudStore(firebaseConfig) : localStore();
}

/* ---------------------------------------------------------------- local --- */

function localStore() {
  const key = (id) => `mi.local.${id}`;
  const subs = new Map(); // listId -> Set<cb>
  const uid = 'local';

  const read = (id) => {
    try { return JSON.parse(localStorage.getItem(key(id))); } catch { return null; }
  };
  const snapshot = (id) => {
    const data = read(id);
    if (!data) return { list: null, items: [], expenses: [], members: [], missing: true, fromCache: false };
    return {
      list: data.list,
      items: Object.values(data.items),
      expenses: Object.values(data.expenses || {}),
      members: [{ uid, name: data.list.createdBy, joinedAt: data.list.createdAt }],
      missing: false,
      fromCache: false,
    };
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
    uid,
    async createList(id, name, myName, type = 'shopping') {
      const now = Date.now();
      localStorage.setItem(key(id), JSON.stringify({
        list: { id, name, type, owner: uid, createdBy: myName, createdAt: now, updatedAt: now },
        items: {},
        expenses: {},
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
    async putExpense(listId, expenseId, fields) {
      write(listId, (d) => {
        d.expenses ||= {};
        d.expenses[expenseId] = { ...(d.expenses[expenseId] || {}), ...fields, id: expenseId, updatedAt: Date.now() };
      });
    },
    async deleteExpense(listId, expenseId) {
      write(listId, (d) => { delete d.expenses?.[expenseId]; });
    },
    async join() { throw new Error('Compartir no está disponible en modo local'); },
    async leave(listId) { localStorage.removeItem(key(listId)); },
    async removeMember() {},
    async resetInvite() {},
    async deleteList(listId) { localStorage.removeItem(key(listId)); emit(listId); },
    async setMyName(listId, name) {
      write(listId, (d) => { d.list.createdBy = name; });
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
  const { getAuth, signInAnonymously, onAuthStateChanged, connectAuthEmulator } = auth;
  const {
    initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
    doc, collection, setDoc, deleteDoc, onSnapshot, writeBatch,
  } = fs;

  const app = initializeApp(config);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  const a = getAuth(app);
  if (emulator) {
    connectAuthEmulator(a, `http://${emulator.host}:${emulator.authPort}`, { disableWarnings: true });
    connectFirestoreEmulator(db, emulator.host, emulator.firestorePort);
  }

  // Sesión anónima: cada teléfono obtiene un usuario sin pedir correo ni contraseña.
  const user = await new Promise((resolve, reject) => {
    const stop = onAuthStateChanged(a, (u) => {
      if (u) { stop(); resolve(u); }
    });
    if (!a.currentUser) signInAnonymously(a).catch((err) => { stop(); reject(err); });
  });
  const uid = user.uid;

  const listRef = (id) => doc(db, 'lists', id);
  const itemRef = (listId, itemId) => doc(db, 'lists', listId, 'items', itemId);
  const memberRef = (listId, memberUid) => doc(db, 'lists', listId, 'members', memberUid);
  const itemsCol = (listId) => collection(db, 'lists', listId, 'items');
  const membersCol = (listId) => collection(db, 'lists', listId, 'members');
  const expenseRef = (listId, expenseId) => doc(db, 'lists', listId, 'expenses', expenseId);
  const expensesCol = (listId) => collection(db, 'lists', listId, 'expenses');

  // Sin conexión, las promesas de escritura no se resuelven hasta que vuelve la señal,
  // pero el cambio ya se ve en la app. Por eso no se esperan.
  const fire = (p) => { p.catch((err) => console.error('Error al guardar', err)); };

  // Firestore admite hasta 500 operaciones por lote.
  function batches(ops) {
    for (let i = 0; i < ops.length; i += 450) {
      const b = writeBatch(db);
      ops.slice(i, i + 450).forEach((op) => op(b));
      fire(b.commit());
    }
  }

  return {
    mode: 'cloud',
    uid,
    async createList(id, name, myName, type = 'shopping') {
      const now = Date.now();
      const code = newId(12);
      const b = writeBatch(db);
      b.set(listRef(id), {
        name, type, owner: uid, inviteCode: code, createdBy: myName, createdAt: now, updatedAt: now,
      });
      b.set(memberRef(id, uid), { name: myName, code, joinedAt: now });
      const p = b.commit();
      fire(p);
      return p; // sin conexión no se resuelve hasta que vuelva la señal
    },
    async renameList(id, name) {
      fire(setDoc(listRef(id), { name, updatedAt: Date.now() }, { merge: true }));
    },
    watchList(id, cb) {
      let list, items, expenses, members;
      const cacheFlags = { list: true, items: true, expenses: true, members: true };
      let stopped = false;
      const out = () => {
        if (stopped || [list, items, expenses, members].includes(undefined)) return;
        cb({
          list,
          items,
          expenses,
          members,
          missing: list === null && !cacheFlags.list,
          denied: false,
          fromCache: Object.values(cacheFlags).some(Boolean),
        });
      };
      const unsubs = [];
      const stopAll = () => { stopped = true; unsubs.forEach((u) => u()); };
      const onErr = (err) => {
        if (stopped) return;
        stopAll();
        if (err.code === 'permission-denied') {
          // No soy miembro (o la lista no existe: para quien no es miembro no se distingue).
          cb({ list: null, items: [], expenses: [], members: [], missing: false, denied: true, fromCache: false });
        } else {
          console.error(err);
        }
      };
      // Primero la lista y los miembros; cuando se sabe el tipo de lista, se escucha
      // solo su colección (productos o gastos). La otra queda vacía.
      let contentFor = null;
      const watchContent = (type) => {
        if (contentFor === type) return;
        contentFor = type;
        const isExp = type === 'expenses';
        if (isExp) { items = []; cacheFlags.items = false; } else { expenses = []; cacheFlags.expenses = false; }
        const col = isExp ? expensesCol(id) : itemsCol(id);
        unsubs.push(onSnapshot(col, { includeMetadataChanges: true }, (s) => {
          const docs = s.docs.map((d) => ({ id: d.id, ...d.data() }));
          if (isExp) { expenses = docs; cacheFlags.expenses = s.metadata.fromCache; } else { items = docs; cacheFlags.items = s.metadata.fromCache; }
          out();
        }, onErr));
      };
      unsubs.push(onSnapshot(listRef(id), { includeMetadataChanges: true }, (s) => {
        list = s.exists() ? { id: s.id, ...s.data() } : null;
        cacheFlags.list = s.metadata.fromCache;
        if (list) watchContent(list.type === 'expenses' ? 'expenses' : 'shopping');
        else if (!s.metadata.fromCache) { items = []; expenses = []; }
        out();
      }, onErr));
      unsubs.push(onSnapshot(membersCol(id), { includeMetadataChanges: true }, (s) => {
        members = s.docs.map((d) => ({ uid: d.id, name: d.data().name, joinedAt: d.data().joinedAt }));
        cacheFlags.members = s.metadata.fromCache;
        out();
      }, onErr));
      return stopAll;
    },
    async putItem(listId, itemId, fields) {
      fire(setDoc(itemRef(listId, itemId), { ...fields, updatedAt: Date.now() }, { merge: true }));
    },
    async deleteItem(listId, itemId) {
      fire(deleteDoc(itemRef(listId, itemId)));
    },
    async clearBought(listId, ids) {
      batches(ids.map((itemId) => (b) => b.delete(itemRef(listId, itemId))));
    },
    async putExpense(listId, expenseId, fields) {
      fire(setDoc(expenseRef(listId, expenseId), { ...fields, updatedAt: Date.now() }, { merge: true }));
    },
    async deleteExpense(listId, expenseId) {
      fire(deleteDoc(expenseRef(listId, expenseId)));
    },
    async join(listId, code, myName) {
      // Se espera la confirmación del servidor: si el código no es válido, falla acá.
      await setDoc(memberRef(listId, uid), { name: myName, code, joinedAt: Date.now() });
    },
    async leave(listId) {
      fire(deleteDoc(memberRef(listId, uid)));
    },
    async removeMember(listId, memberUid) {
      const b = writeBatch(db);
      b.set(listRef(listId), { inviteCode: newId(12), updatedAt: Date.now() }, { merge: true });
      b.delete(memberRef(listId, memberUid));
      fire(b.commit());
    },
    async resetInvite(listId) {
      fire(setDoc(listRef(listId), { inviteCode: newId(12), updatedAt: Date.now() }, { merge: true }));
    },
    async deleteList(listId, { items = [], expenses = [], members = [] }) {
      // Primero productos y gastos; al final, en un mismo lote, los miembros y la lista.
      batches([
        ...items.map((itemId) => (b) => b.delete(itemRef(listId, itemId))),
        ...expenses.map((expenseId) => (b) => b.delete(expenseRef(listId, expenseId))),
      ]);
      const b = writeBatch(db);
      members.forEach((m) => b.delete(memberRef(listId, m)));
      b.delete(listRef(listId));
      fire(b.commit());
    },
    async setMyName(listId, name) {
      fire(setDoc(memberRef(listId, uid), { name }, { merge: true }));
    },
  };
}
