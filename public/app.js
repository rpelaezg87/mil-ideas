import { createStore } from './store.js';

/* ------------------------------------------------------------- utilidades --- */

const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
const sheetRoot = $('#sheet-root');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

// IDs aleatorios difíciles de adivinar (funciona también fuera de HTTPS).
const uid = (bytes = 12) => Array.from(
  crypto.getRandomValues(new Uint8Array(bytes)),
  (b) => b.toString(36).padStart(2, '0'),
).join('').slice(0, bytes * 2);

const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
  del(k) { localStorage.removeItem(k); },
};

const nf = new Intl.NumberFormat('es', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const nf2 = new Intl.NumberFormat('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n) => {
  const r = Math.round(n * 100) / 100;
  return `$ ${Number.isInteger(r) ? nf.format(r) : nf2.format(r)}`;
};
const qtyText = (q) => nf.format(q);
const parseNum = (s) => {
  const t = String(s ?? '').trim().replace(/\s/g, '');
  if (!t) return null;
  // Acepta "1.234,50", "1234,5" y "1234.5".
  const norm = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  const n = Number(norm);
  return Number.isFinite(n) ? n : NaN;
};
const subtotal = (i) => (i.price == null ? 0 : i.price * (i.qty || 1));
const byName = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' });

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

const icon = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  cart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L21 8H6.2"/><circle cx="9.5" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/></svg>',
  tasks: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7a2 2 0 0 1 2-2h11v4"/><path d="M4 7v10a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2z"/><circle cx="16" cy="14" r="1.2"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>',
};

/* ------------------------------------------------------------------ estado --- */

const S = {
  store: null,
  me: ls.get('mi.me', ''),
  lists: ls.get('mi.lists', []), // [{ id, name }] listas a las que pertenezco
  view: null, // { id, list, items, missing, fromCache }
  unwatch: null,
  filter: 'all', // 'all' | '' (sin lugar) | nombre del lugar
  installPrompt: null,
};

const saveLists = () => ls.set('mi.lists', S.lists);
const knownPlaces = () => ls.get('mi.places', []);
function rememberPlace(p) {
  if (!p) return;
  const all = knownPlaces().filter((x) => x.toLowerCase() !== p.toLowerCase());
  ls.set('mi.places', [p, ...all].slice(0, 30));
}
function upsertMyList(id, name) {
  const found = S.lists.find((l) => l.id === id);
  if (found) { if (name && found.name !== name) { found.name = name; saveLists(); } return; }
  S.lists.unshift({ id, name: name || 'Lista' });
  saveLists();
}

/* ------------------------------------------------------------------ router --- */

function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

function route() {
  closeSheet(true);
  // Enlaces de invitación: ...?l=ID
  const params = new URLSearchParams(location.search);
  const invite = params.get('l');
  if (invite) {
    history.replaceState(null, '', `${location.pathname}#/l/${encodeURIComponent(invite)}`);
  }
  if (!S.me) return showWelcome();
  const m = location.hash.match(/^#\/l\/([A-Za-z0-9_-]{6,64})/);
  if (m) return openList(m[1]);
  return showHome();
}

/* ---------------------------------------------------------------- bienvenida --- */

function showWelcome() {
  stopWatching();
  app.innerHTML = `
    <main class="welcome">
      <img src="icons/icon-192.png" alt="" class="welcome-logo" width="72" height="72">
      <h1>Mil Ideas</h1>
      <p class="muted">Herramientas útiles para organizarse en grupo. Empezamos por la lista de compras compartida.</p>
      <form id="welcome-form" class="stack">
        <label class="field">
          <span>¿Cómo te llamas?</span>
          <input name="me" required maxlength="40" autocomplete="given-name" placeholder="Tu nombre" enterkeyhint="go">
        </label>
        <button class="btn primary block" type="submit">Empezar</button>
      </form>
      <p class="hint">Tu nombre aparece junto a lo que agregas a una lista compartida.</p>
    </main>`;
  const form = $('#welcome-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const me = form.me.value.trim().slice(0, 40);
    if (!me) return;
    S.me = me;
    ls.set('mi.me', me);
    route();
  });
}

/* ------------------------------------------------------------------- inicio --- */

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function showHome() {
  stopWatching();
  S.view = null;
  const summaries = ls.get('mi.summaries', {});
  const showIOSHint = isIOS() && !isStandalone() && !ls.get('mi.hideIOSHint', false);

  app.innerHTML = `
    <header class="topbar home">
      <div>
        <p class="eyebrow">Hola, ${esc(S.me)}</p>
        <h1>Mil Ideas</h1>
      </div>
      ${S.installPrompt ? '<button class="btn small" data-act="install">Instalar</button>' : ''}
    </header>
    <main class="content">
      ${showIOSHint ? `
        <section class="card hint-card">
          <p><strong>Instala la app en tu iPhone:</strong> toca ${icon.share} <em>Compartir</em> y luego <em>Agregar a inicio</em>.</p>
          <button class="link" data-act="hide-ios-hint">Entendido</button>
        </section>` : ''}
      ${S.store.mode === 'local' ? `
        <section class="card warn-card">
          <p><strong>Modo local.</strong> Las listas se guardan solo en este dispositivo. Para compartirlas, falta conectar la base de datos (ver README).</p>
        </section>` : ''}

      <h2 class="section-title">Herramientas</h2>
      <div class="tools">
        <button class="tool" data-act="new-list">
          <span class="tool-icon">${icon.cart}</span>
          <span class="tool-name">Lista de compras</span>
          <span class="tool-desc">Qué comprar, cuánto cuesta y dónde</span>
        </button>
        <div class="tool soon" aria-disabled="true">
          <span class="tool-icon">${icon.tasks}</span>
          <span class="tool-name">Tareas</span>
          <span class="tool-desc">Próximamente</span>
        </div>
        <div class="tool soon" aria-disabled="true">
          <span class="tool-icon">${icon.wallet}</span>
          <span class="tool-name">Gastos compartidos</span>
          <span class="tool-desc">Próximamente</span>
        </div>
      </div>

      <div class="section-head">
        <h2 class="section-title">Mis listas</h2>
        ${S.store.mode === 'cloud' ? '<button class="link" data-act="join">Unirme con un código</button>' : ''}
      </div>
      ${S.lists.length ? `<ul class="lists">${S.lists.map((l) => {
        const s = summaries[l.id];
        const meta = s
          ? (s.pending ? `${s.pending} por comprar${s.pendingTotal ? ` · ${money(s.pendingTotal)}` : ''}` : 'Todo comprado')
          : 'Abrir';
        return `
          <li><a class="list-row" href="#/l/${esc(l.id)}">
            <span class="list-icon">${icon.cart}</span>
            <span class="list-text"><strong>${esc(l.name)}</strong><span class="muted">${esc(meta)}</span></span>
            <span class="chev" aria-hidden="true">›</span>
          </a></li>`;
      }).join('')}</ul>` : `
        <div class="empty">
          <p>Aún no tienes listas.</p>
          <button class="btn primary" data-act="new-list">${icon.plus} Crear una lista</button>
        </div>`}
    </main>`;
}

/* ----------------------------------------------------------- lista de compras --- */

function stopWatching() {
  if (S.unwatch) { S.unwatch(); S.unwatch = null; }
}

function openList(id) {
  if (S.view?.id === id && S.unwatch) return renderList();
  stopWatching();
  S.filter = 'all';
  const cachedName = S.lists.find((l) => l.id === id)?.name;
  S.view = { id, list: cachedName ? { id, name: cachedName } : null, items: [], loading: true };
  renderList();
  S.unwatch = S.store.watchList(id, (snap) => {
    if (S.view?.id !== id) return;
    S.view = { id, ...snap, loading: false };
    if (snap.list) {
      upsertMyList(id, snap.list.name);
      saveSummary(id, snap.items);
    }
    renderList();
  });
}

function saveSummary(id, items) {
  const pending = items.filter((i) => !i.bought);
  const all = ls.get('mi.summaries', {});
  all[id] = { pending: pending.length, pendingTotal: pending.reduce((s, i) => s + subtotal(i), 0) };
  ls.set('mi.summaries', all);
}

function renderList() {
  const v = S.view;
  if (!v) return;

  if (v.missing) {
    app.innerHTML = `
      ${listHeader('Lista no encontrada', false)}
      <main class="content"><div class="empty">
        <p>Esta lista no existe o fue eliminada.</p>
        <button class="btn" data-act="leave">Quitarla de mis listas</button>
      </div></main>`;
    return;
  }
  if (!v.list) {
    app.innerHTML = `
      ${listHeader('Cargando…', false)}
      <main class="content"><div class="empty">
        <p class="muted">${navigator.onLine ? 'Cargando la lista…' : 'Sin conexión. La lista se cargará cuando vuelva la señal.'}</p>
      </div></main>`;
    return;
  }

  const items = v.items;
  const places = [...new Set(items.map((i) => i.place).filter(Boolean))].sort(byName);
  const hasNoPlace = items.some((i) => !i.place);
  if (S.filter !== 'all' && !(S.filter === '' ? hasNoPlace : places.includes(S.filter))) S.filter = 'all';

  const visible = items.filter((i) => (
    S.filter === 'all' || (S.filter === '' ? !i.place : i.place === S.filter)
  ));
  const pending = visible.filter((i) => !i.bought);
  const bought = visible.filter((i) => i.bought);
  const pendingTotal = pending.reduce((s, i) => s + subtotal(i), 0);
  const boughtTotal = bought.reduce((s, i) => s + subtotal(i), 0);
  const noPrice = pending.filter((i) => i.price == null).length;
  const progress = visible.length ? Math.round((bought.length / visible.length) * 100) : 0;

  // Pendientes agrupados por lugar.
  const groups = new Map();
  pending
    .slice()
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    .forEach((i) => {
      const k = i.place || '';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(i);
    });
  const groupKeys = [...groups.keys()].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : byName(a, b)));

  const chips = (places.length + (hasNoPlace ? 1 : 0)) > 1 ? `
    <nav class="chips" aria-label="Filtrar por lugar">
      <button class="chip ${S.filter === 'all' ? 'on' : ''}" data-act="filter" data-place="__all">Todos</button>
      ${places.map((p) => `<button class="chip ${S.filter === p ? 'on' : ''}" data-act="filter" data-place="${esc(p)}">${esc(p)}</button>`).join('')}
      ${hasNoPlace ? `<button class="chip ${S.filter === '' ? 'on' : ''}" data-act="filter" data-place="">Sin lugar</button>` : ''}
    </nav>` : '';

  app.innerHTML = `
    ${listHeader(v.list.name, true)}
    <main class="content list-content">
      <section class="summary card">
        <div class="summary-main">
          <div>
            <p class="eyebrow">Por comprar</p>
            <p class="big">${money(pendingTotal)}</p>
          </div>
          <div class="summary-side">
            <p><strong>${pending.length}</strong> ${pending.length === 1 ? 'producto' : 'productos'}</p>
            ${bought.length ? `<p class="muted">${money(boughtTotal)} en el carrito</p>` : ''}
          </div>
        </div>
        <div class="bar" role="progressbar" aria-valuenow="${progress}" aria-valuemin="0" aria-valuemax="100" aria-label="Progreso de compra"><span style="width:${progress}%"></span></div>
        ${noPrice ? `<p class="muted small">${noPrice} sin precio, no incluidos en el total</p>` : ''}
      </section>

      ${chips}

      ${!items.length ? `
        <div class="empty">
          <p>La lista está vacía.</p>
          <p class="muted">Agrega lo que hay que comprar, el precio y dónde.</p>
        </div>` : ''}

      ${groupKeys.map((k) => {
        const g = groups.get(k);
        const t = g.reduce((s, i) => s + subtotal(i), 0);
        return `
          <section class="group">
            ${S.filter === 'all' ? `<h3 class="group-title">${icon.pin}<span>${esc(k || 'Sin lugar')}</span>${t ? `<span class="muted">${money(t)}</span>` : ''}</h3>` : ''}
            <ul class="items">${g.map(itemRow).join('')}</ul>
          </section>`;
      }).join('')}

      ${pending.length === 0 && bought.length > 0 ? '<p class="all-done">¡Listo! Ya tienen todo.</p>' : ''}

      ${bought.length ? `
        <section class="group bought">
          <h3 class="group-title">${icon.check}<span>En el carrito</span><span class="muted">${bought.length}</span></h3>
          <ul class="items">${bought.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).map(itemRow).join('')}</ul>
          <button class="link danger" data-act="clear-bought">Quitar comprados de la lista</button>
        </section>` : ''}
    </main>
    <button class="fab" data-act="add">${icon.plus}<span>Agregar</span></button>`;
}

function listHeader(title, actions) {
  return `
    <header class="topbar">
      <button class="icon-btn" data-act="home" aria-label="Volver">${icon.back}</button>
      <h1 class="title" ${actions ? 'data-act="rename"' : ''}>${esc(title)}</h1>
      ${actions ? `
        ${S.store.mode === 'cloud' ? `<button class="icon-btn" data-act="share" aria-label="Compartir">${icon.share}</button>` : ''}
        <button class="icon-btn" data-act="menu" aria-label="Más opciones">${icon.more}</button>` : '<span class="icon-btn-spacer"></span>'}
    </header>`;
}

function itemRow(i) {
  const details = [];
  if (i.qty && i.qty !== 1) details.push(`${qtyText(i.qty)} ×${i.price != null ? ` ${money(i.price)}` : ''}`);
  if (i.bought && i.place && S.filter === 'all') details.push(esc(i.place));
  const who = i.bought ? (i.boughtBy ? `lo compró ${i.boughtBy}` : '') : (i.addedBy && i.addedBy !== S.me ? i.addedBy : '');
  if (who) details.push(esc(who));
  return `
    <li class="item ${i.bought ? 'done' : ''}">
      <button class="check" data-act="toggle" data-id="${esc(i.id)}" aria-pressed="${i.bought ? 'true' : 'false'}" aria-label="${i.bought ? 'Marcar como pendiente' : 'Marcar como comprado'}: ${esc(i.name)}">${icon.check}</button>
      <button class="item-body" data-act="edit" data-id="${esc(i.id)}">
        <span class="item-name">${esc(i.name)}</span>
        ${details.length ? `<span class="item-meta">${details.join(' · ')}</span>` : ''}
      </button>
      <span class="item-price">${i.price != null ? money(subtotal(i)) : '<span class="muted">—</span>'}</span>
    </li>`;
}

/* ------------------------------------------------------------------ hojas --- */

let sheetCleanup = null;
function openSheet(html, mount) {
  closeSheet(true);
  sheetRoot.innerHTML = `
    <div class="backdrop" data-close></div>
    <div class="sheet" role="dialog" aria-modal="true">
      <div class="grabber" aria-hidden="true"></div>
      ${html}
    </div>`;
  requestAnimationFrame(() => sheetRoot.classList.add('open'));
  const sheet = $('.sheet', sheetRoot);
  sheetRoot.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeSheet()));
  const onKey = (e) => { if (e.key === 'Escape') closeSheet(); };
  document.addEventListener('keydown', onKey);
  sheetCleanup = () => document.removeEventListener('keydown', onKey);
  mount?.(sheet);
}

function closeSheet(immediate = false) {
  if (!sheetRoot.firstChild) return;
  sheetCleanup?.();
  sheetCleanup = null;
  if (immediate) { sheetRoot.classList.remove('open'); sheetRoot.innerHTML = ''; return; }
  sheetRoot.classList.remove('open');
  const html = sheetRoot.innerHTML;
  setTimeout(() => { if (sheetRoot.innerHTML === html) sheetRoot.innerHTML = ''; }, 260);
}

function itemSheet(item) {
  const v = S.view;
  const isNew = !item;
  const listPlaces = [...new Set(v.items.map((i) => i.place).filter(Boolean))];
  const places = [...new Set([...listPlaces, ...knownPlaces()])].slice(0, 12);
  const lastPlace = isNew ? (S.filter !== 'all' && S.filter ? S.filter : ls.get('mi.lastPlace', '')) : item.place;

  openSheet(`
    <form class="sheet-form" novalidate>
      <h2>${isNew ? 'Agregar producto' : 'Editar producto'}</h2>
      <label class="field">
        <span>Producto</span>
        <input name="name" required maxlength="120" autocomplete="off" placeholder="Ej: Leche" enterkeyhint="next" value="${esc(item?.name)}">
      </label>
      <div class="row">
        <label class="field">
          <span>Cantidad</span>
          <input name="qty" inputmode="decimal" autocomplete="off" value="${esc(item ? qtyText(item.qty ?? 1) : '1')}">
        </label>
        <label class="field">
          <span>Precio por unidad</span>
          <input name="price" inputmode="decimal" autocomplete="off" placeholder="$ 0" value="${item?.price != null ? esc(nf.format(item.price)) : ''}">
        </label>
      </div>
      <label class="field">
        <span>Lugar</span>
        <input name="place" maxlength="60" autocomplete="off" placeholder="Ej: Supermercado, Feria" value="${esc(lastPlace)}">
      </label>
      ${places.length ? `<div class="chips tight">${places.map((p) => `<button type="button" class="chip" data-place="${esc(p)}">${esc(p)}</button>`).join('')}</div>` : ''}
      <p class="form-error" aria-live="polite"></p>
      <div class="actions">
        ${isNew ? '<button type="button" class="btn" data-close>Listo</button>' : '<button type="button" class="btn danger-ghost" data-delete>Eliminar</button>'}
        <button type="submit" class="btn primary">${isNew ? 'Agregar' : 'Guardar'}</button>
      </div>
    </form>`, (sheet) => {
    const form = $('form', sheet);
    const err = $('.form-error', sheet);
    sheet.querySelectorAll('.chip[data-place]').forEach((c) => c.addEventListener('click', () => {
      form.place.value = c.dataset.place;
    }));
    if (isNew) setTimeout(() => form.name.focus(), 60);

    $('[data-delete]', sheet)?.addEventListener('click', () => {
      S.store.deleteItem(v.id, item.id);
      closeSheet();
      toast(`Se eliminó “${item.name}”`);
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = form.name.value.trim();
      const qty = parseNum(form.qty.value) ?? 1;
      const price = parseNum(form.price.value);
      const place = form.place.value.trim().slice(0, 60);
      if (!name) { err.textContent = 'Escribe el nombre del producto.'; form.name.focus(); return; }
      if (!(qty > 0) || qty > 9999) { err.textContent = 'La cantidad tiene que ser un número mayor que 0.'; form.qty.focus(); return; }
      if (Number.isNaN(price) || (price != null && (price < 0 || price >= 1e8))) { err.textContent = 'El precio no es válido.'; form.price.focus(); return; }
      err.textContent = '';
      rememberPlace(place);
      ls.set('mi.lastPlace', place);

      if (isNew) {
        S.store.putItem(v.id, uid(10), {
          name: name.slice(0, 120), qty, price, place,
          bought: false, addedBy: S.me, boughtBy: '', createdAt: Date.now(),
        });
        toast(`Se agregó “${name}”`);
        // Seguir agregando: se mantiene el lugar.
        form.name.value = '';
        form.qty.value = '1';
        form.price.value = '';
        form.name.focus();
      } else {
        S.store.putItem(v.id, item.id, { name: name.slice(0, 120), qty, price, place });
        closeSheet();
      }
    });
  });
}

function shareSheet() {
  const v = S.view;
  const url = `${location.origin}${location.pathname}?l=${encodeURIComponent(v.id)}`;
  const canShare = typeof navigator.share === 'function';
  openSheet(`
    <div class="sheet-form">
      <h2>Compartir “${esc(v.list.name)}”</h2>
      <p class="muted">Cualquiera con este enlace puede ver la lista y editarla.</p>
      <div class="share-box">
        <input readonly value="${esc(url)}" aria-label="Enlace de la lista">
      </div>
      <p class="muted small">O pueden entrar a la app, tocar <em>Unirme con un código</em> y escribir: <strong class="code">${esc(v.id)}</strong></p>
      <div class="actions">
        <button type="button" class="btn" data-copy>Copiar enlace</button>
        ${canShare ? '<button type="button" class="btn primary" data-share>Enviar…</button>' : ''}
      </div>
    </div>`, (sheet) => {
    $('[data-copy]', sheet).addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(url); toast('Enlace copiado'); } catch {
        $('input', sheet).select();
        toast('Selecciona y copia el enlace');
      }
    });
    $('[data-share]', sheet)?.addEventListener('click', async () => {
      try {
        await navigator.share({ title: v.list.name, text: `Te comparto la lista “${v.list.name}” en Mil Ideas:`, url });
        closeSheet();
      } catch { /* cancelado */ }
    });
  });
}

function menuSheet() {
  const v = S.view;
  const boughtCount = v.items.filter((i) => i.bought).length;
  openSheet(`
    <div class="menu">
      <button data-m="rename">Cambiar nombre de la lista</button>
      ${S.store.mode === 'cloud' ? '<button data-m="share">Compartir lista</button>' : ''}
      ${boughtCount ? `<button data-m="clear">Quitar comprados (${boughtCount})</button>` : ''}
      <button data-m="me">Cambiar mi nombre (${esc(S.me)})</button>
      <button data-m="leave" class="danger">${S.store.mode === 'cloud' ? 'Salir de esta lista' : 'Eliminar lista'}</button>
      <button data-close class="cancel">Cancelar</button>
    </div>`, (sheet) => {
    sheet.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.m;
      closeSheet(true);
      if (m === 'rename') renameSheet();
      if (m === 'share') shareSheet();
      if (m === 'clear') clearBought();
      if (m === 'me') meSheet();
      if (m === 'leave') leaveList();
    }));
  });
}

function textSheet({ title, label, value, placeholder, max, submit, onSave }) {
  openSheet(`
    <form class="sheet-form">
      <h2>${esc(title)}</h2>
      <label class="field">
        <span>${esc(label)}</span>
        <input name="v" required maxlength="${max}" autocomplete="off" value="${esc(value)}" placeholder="${esc(placeholder)}" enterkeyhint="done">
      </label>
      <div class="actions">
        <button type="button" class="btn" data-close>Cancelar</button>
        <button type="submit" class="btn primary">${esc(submit)}</button>
      </div>
    </form>`, (sheet) => {
    const form = $('form', sheet);
    setTimeout(() => { form.v.focus(); form.v.select(); }, 60);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = form.v.value.trim().slice(0, max);
      if (!val) return;
      closeSheet(true);
      onSave(val);
    });
  });
}

function renameSheet() {
  const v = S.view;
  textSheet({
    title: 'Nombre de la lista', label: 'Nombre', value: v.list.name, placeholder: 'Ej: Compras de la semana',
    max: 80, submit: 'Guardar',
    onSave: (name) => { S.store.renameList(v.id, name); upsertMyList(v.id, name); },
  });
}

function meSheet() {
  textSheet({
    title: 'Tu nombre', label: 'Nombre', value: S.me, placeholder: 'Tu nombre', max: 40, submit: 'Guardar',
    onSave: (name) => { S.me = name; ls.set('mi.me', name); route(); },
  });
}

function newListSheet() {
  textSheet({
    title: 'Nueva lista de compras', label: 'Nombre', value: '', placeholder: 'Ej: Compras de la semana',
    max: 80, submit: 'Crear',
    onSave: async (name) => {
      const id = uid(12);
      await S.store.createList(id, name, S.me);
      upsertMyList(id, name);
      go(`#/l/${id}`);
    },
  });
}

function joinSheet() {
  textSheet({
    title: 'Unirme a una lista', label: 'Código o enlace', value: '', placeholder: 'Pega el enlace o escribe el código',
    max: 300, submit: 'Unirme',
    onSave: (val) => {
      const m = val.match(/[?&]l=([A-Za-z0-9_-]{6,64})/) || val.match(/#\/l\/([A-Za-z0-9_-]{6,64})/) || val.match(/^([A-Za-z0-9_-]{6,64})$/);
      if (!m) { toast('Ese código no parece válido'); return; }
      go(`#/l/${m[1]}`);
    },
  });
}

function clearBought() {
  const v = S.view;
  const ids = v.items.filter((i) => i.bought).map((i) => i.id);
  if (!ids.length) return;
  if (!confirm(`¿Quitar ${ids.length} ${ids.length === 1 ? 'producto comprado' : 'productos comprados'} de la lista?`)) return;
  S.store.clearBought(v.id, ids);
  toast('Se quitaron los comprados');
}

function leaveList() {
  const v = S.view;
  const local = S.store.mode === 'local';
  const msg = local
    ? '¿Eliminar esta lista? No se puede deshacer.'
    : '¿Salir de esta lista? Seguirá existiendo para los demás y podrás volver con el enlace.';
  if (v.list && !confirm(msg)) return;
  S.lists = S.lists.filter((l) => l.id !== v.id);
  saveLists();
  const sums = ls.get('mi.summaries', {});
  delete sums[v.id];
  ls.set('mi.summaries', sums);
  if (local) ls.del(`mi.local.${v.id}`);
  go('#/');
}

/* ---------------------------------------------------------------- eventos --- */

app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const v = S.view;

  if (act === 'home') go('#/');
  if (act === 'new-list') newListSheet();
  if (act === 'join') joinSheet();
  if (act === 'add') itemSheet(null);
  if (act === 'share') shareSheet();
  if (act === 'menu') menuSheet();
  if (act === 'rename') renameSheet();
  if (act === 'clear-bought') clearBought();
  if (act === 'leave') leaveList();
  if (act === 'hide-ios-hint') { ls.set('mi.hideIOSHint', true); showHome(); }
  if (act === 'filter') {
    S.filter = el.dataset.place === '__all' ? 'all' : el.dataset.place;
    renderList();
  }
  if (act === 'edit') {
    const item = v?.items.find((i) => i.id === el.dataset.id);
    if (item) itemSheet(item);
  }
  if (act === 'toggle') {
    const item = v?.items.find((i) => i.id === el.dataset.id);
    if (!item) return;
    const bought = !item.bought;
    navigator.vibrate?.(10);
    S.store.putItem(v.id, item.id, { bought, boughtBy: bought ? S.me : '' });
  }
  if (act === 'install' && S.installPrompt) {
    S.installPrompt.prompt();
    await S.installPrompt.userChoice.catch(() => {});
    S.installPrompt = null;
    showHome();
  }
});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  S.installPrompt = e;
  if (!S.view && S.me) showHome();
});
window.addEventListener('appinstalled', () => { S.installPrompt = null; });
window.addEventListener('hashchange', route);

function updateNet() {
  document.body.classList.toggle('offline', !navigator.onLine);
}
window.addEventListener('online', () => { updateNet(); if (S.view && !S.view.list) renderList(); });
window.addEventListener('offline', updateNet);

/* ---------------------------------------------------------------- arranque --- */

async function start() {
  updateNet();
  try {
    S.store = await createStore();
  } catch (err) {
    console.error(err);
    app.innerHTML = `
      <main class="welcome">
        <h1>No se pudo conectar</h1>
        <p class="muted">${navigator.onLine
    ? 'Hubo un problema al conectar con la base de datos. Revisa la configuración de Firebase.'
    : 'Abre la app con conexión a internet la primera vez.'}</p>
        <button class="btn primary" onclick="location.reload()">Reintentar</button>
      </main>`;
    return;
  }
  route();
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(console.error));
}

start();
