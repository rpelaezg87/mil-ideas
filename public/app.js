import { createStore, newId } from './store.js';
import { balances, settleUp, totalSpent, myShare, today, toCents } from './expenses.js';
import { dueBucket, sortTasks, dueText, taskStats, addDays } from './tasks.js';
import { productEmoji, productKey, duplicates, placeEmoji } from './products.js';

/* ------------------------------------------------------------- utilidades --- */

const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
const sheetRoot = $('#sheet-root');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));


const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
  del(k) { localStorage.removeItem(k); },
};

const nf = new Intl.NumberFormat('es', { minimumFractionDigits: 0, maximumFractionDigits: 2, useGrouping: 'always' });
const nf2 = new Intl.NumberFormat('es', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
// Para los campos de los formularios: sin separador de miles ("1200,5").
const nfIn = new Intl.NumberFormat('es', { minimumFractionDigits: 0, maximumFractionDigits: 2, useGrouping: false });
const money = (n) => {
  const r = Math.round(n * 100) / 100;
  return `$ ${Number.isInteger(r) ? nf.format(r) : nf2.format(r)}`;
};
const qtyText = (q) => nf.format(q);
const parseNum = (s) => {
  const t = String(s ?? '').trim().replace(/\s/g, '');
  if (!t) return null;
  // Acepta "1.234,50", "1234,5", "1.200" (mil doscientos) y "1234.5".
  const norm = t.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t;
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
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  cart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L21 8H6.2"/><circle cx="9.5" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/></svg>',
  tasks: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7a2 2 0 0 1 2-2h11v4"/><path d="M4 7v10a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2z"/><circle cx="16" cy="14" r="1.2"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
  note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4M8 9h8M8 13h5"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  receipt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
  swap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h13l-4-4M17 17H4l4 4"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>',
};

/* ------------------------------------------------------------------ estado --- */

const S = {
  store: null,
  me: ls.get('mi.me', ''),
  avatar: ls.get('mi.avatar', ''),
  lists: ls.get('mi.lists', []), // [{ id, name }] listas a las que pertenezco
  view: null, // { id, list, items, missing, fromCache }
  unwatch: null,
  filter: 'all', // 'all' | '' (sin lugar) | nombre del lugar
  installPrompt: null,
  creating: new Map(), // listId -> promesa de creación pendiente de confirmar
  openToken: null,
};

const saveLists = () => ls.set('mi.lists', S.lists);
const knownPlaces = () => ls.get('mi.places', []);
function rememberPlace(p) {
  if (!p) return;
  const all = knownPlaces().filter((x) => x.toLowerCase() !== p.toLowerCase());
  ls.set('mi.places', [p, ...all].slice(0, 30));
}
function upsertMyList(id, name, type) {
  const found = S.lists.find((l) => l.id === id);
  if (found) {
    if ((name && found.name !== name) || (type && found.type !== type)) {
      if (name) found.name = name;
      if (type) found.type = type;
      saveLists();
    }
    return;
  }
  S.lists.unshift({ id, name: name || 'Lista', type: type || 'shopping' });
  saveLists();
}

/* ------------------------------------------------------------------ router --- */

function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

function route() {
  closeSheet(true);
  // Enlaces de invitación: ...?l=ID&k=CODIGO
  const params = new URLSearchParams(location.search);
  const invite = params.get('l');
  if (invite) {
    const code = params.get('k');
    // En iPhone los enlaces siempre abren Safari, que no comparte datos con la app
    // instalada: antes de unirse aquí, se ofrece copiar la invitación para la app.
    if (code && isIOS() && !isStandalone() && !S.inviteChoice) return showOpenInApp(location.href, invite, code);
    S.inviteChoice = false;
    if (code) ls.set(`mi.invite.${invite}`, code);
    history.replaceState(null, '', `${location.pathname}#/l/${encodeURIComponent(invite)}`);
  }
  if (!S.me) return showWelcome();
  const m = location.hash.match(/^#\/l\/([A-Za-z0-9_-]{6,64})/);
  if (m) return openList(m[1]);
  return showHome();
}

/* ------------------------------------------------ invitación abierta en Safari --- */

function showOpenInApp(url, invite, code) {
  stopWatching();
  stopHomeWatch();
  app.innerHTML = `
    <main class="welcome">
      <img src="icons/icon-192.png" alt="" class="welcome-logo" width="72" height="72">
      <h1>Te invitaron a una lista</h1>
      <p class="muted">¿Ya instalaste Mil Ideas en este iPhone? El iPhone abre los enlaces en Safari, y Safari no comparte datos con la app instalada.</p>
      <div class="stack">
        <button class="btn primary block" id="copy-invite">Copiar invitación para la app</button>
        <ol class="steps hidden" id="invite-steps">
          <li>Abre <strong>Mil Ideas</strong> desde tu pantalla de inicio.</li>
          <li>Toca <strong>Unirme con un enlace</strong>.</li>
          <li>Toca <strong>Pegar</strong> y luego <strong>Unirme</strong>.</li>
        </ol>
        <button class="btn block" id="stay-safari">No tengo la app: seguir en Safari</button>
      </div>
    </main>`;
  $('#copy-invite').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast('Invitación copiada');
    } catch {
      prompt('Copia este enlace:', url);
    }
    $('#invite-steps').classList.remove('hidden');
  });
  $('#stay-safari').addEventListener('click', () => {
    S.inviteChoice = true;
    route();
  });
}

/* ---------------------------------------------------------------- bienvenida --- */

function showWelcome() {
  stopWatching();
  stopHomeWatch();
  let pick = S.avatar || randomAvatar();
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
        <div class="field"><span>Elige tu avatar</span>${avatarPicker(pick)}</div>
        <button class="btn primary block" type="submit">Empezar</button>
      </form>
      <p class="hint">Tu nombre aparece junto a lo que agregas a una lista compartida.</p>
    </main>`;
  const form = $('#welcome-form');
  mountAvatarPicker(form, (k) => { pick = k; });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const me = form.me.value.trim().slice(0, 40);
    if (!me) return;
    S.me = me;
    S.avatar = pick;
    ls.set('mi.me', me);
    ls.set('mi.avatar', pick);
    route();
  });
}

/* ------------------------------------------------------------------- inicio --- */

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// Volver a dibujar sin perder el foco ni el cursor del buscador mientras se escribe.
function captureFocus() {
  const el = document.activeElement;
  if (!el?.dataset?.search) return null;
  return { key: el.dataset.search, start: el.selectionStart, end: el.selectionEnd };
}
function restoreFocus(f) {
  if (!f) return;
  const el = app.querySelector(`[data-search="${f.key}"]`);
  if (!el) return;
  el.focus({ preventScroll: true });
  try { el.setSelectionRange(f.start, f.end); } catch { /* no aplica */ }
}

// Búsqueda sin distinguir mayúsculas ni tildes.
const norm = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

// Anillo de progreso (widget de porcentaje completado).
function ring(pct, size = 44, label = true) {
  const r = 16;
  const c = 2 * Math.PI * r;
  const p = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  return `
    <span class="ring ${pct === 100 ? 'full' : ''}" style="width:${size}px;height:${size}px" role="img" aria-label="${pct == null ? 'Sin productos' : `${p}% completado`}">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle class="ring-bg" cx="20" cy="20" r="${r}"/>
        ${p > 0 ? `<circle class="ring-fg" cx="20" cy="20" r="${r}" stroke-dasharray="${(c * p) / 100} ${c}" transform="rotate(-90 20 20)"/>` : ''}
      </svg>
      ${label ? `<span class="ring-label">${pct == null ? '—' : pct === 100 ? icon.check : `${p}%`}</span>` : ''}
    </span>`;
}

// Nombre de lugar con su ícono (🛒 súper, 🧺 feria, 💊 farmacia…) si se reconoce.
const placeLabel = (p) => `${placeEmoji(p) ? `<span class="place-emoji" aria-hidden="true">${placeEmoji(p)}</span>` : ''}${esc(p)}`;

const pctOf = (done, total) => (total ? Math.round((done / total) * 100) : null);

/* --- inicio: escucha en vivo todas mis listas para que los widgets estén al día --- */

S.home = { q: '', type: 'all' };
S.homeWatch = new Map();
S.homeStatus = {};
let homeTimer;

function watchHomeLists() {
  if (!S.store) return;
  for (const l of S.lists) {
    if (S.homeWatch.has(l.id)) continue;
    S.homeWatch.set(l.id, S.store.watchList(l.id, (snap) => {
      if (snap.denied) S.homeStatus[l.id] = 'denied';
      else if (snap.missing) S.homeStatus[l.id] = 'missing';
      else if (snap.list) {
        delete S.homeStatus[l.id];
        saveSummary(l.id, snap);
        upsertMyList(l.id, snap.list.name, snap.list.type);
      }
      clearTimeout(homeTimer);
      homeTimer = setTimeout(() => { if (!S.view && S.me && !/^#\/l\//.test(location.hash)) showHome(); }, 120);
    }));
  }
}

function stopHomeWatch() {
  S.homeWatch.forEach((u) => u());
  S.homeWatch.clear();
}

function showHome() {
  const f = captureFocus();
  renderHome();
  restoreFocus(f);
}

function renderHome() {
  stopWatching();
  S.view = null;
  watchHomeLists();
  const sums = ls.get('mi.summaries', {});
  const showIOSHint = isIOS() && !isStandalone() && !ls.get('mi.hideIOSHint', false);

  const shopping = S.lists.filter((l) => !l.type || l.type === 'shopping');
  const groups = S.lists.filter((l) => l.type === 'expenses');
  const taskLists = S.lists.filter((l) => l.type === 'tasks');

  // Widgets de resumen
  let pendItems = 0;
  let pendMoney = 0;
  let listsPending = 0;
  let allItems = 0;
  let allBought = 0;
  shopping.forEach((l) => {
    const s = sums[l.id];
    if (!s || S.homeStatus[l.id]) return;
    pendItems += s.pending || 0;
    pendMoney += s.pendingTotal || 0;
    allItems += s.total ?? (s.pending || 0);
    allBought += s.bought || 0;
    if (s.pending) listsPending++;
  });
  const tk = { pending: 0, total: 0, done: 0, overdue: 0, mine: 0 };
  taskLists.forEach((l) => {
    const s = sums[l.id];
    if (!s || S.homeStatus[l.id]) return;
    for (const k of Object.keys(tk)) tk[k] += s[k] || 0;
  });
  let net = 0;
  let groupsOpen = 0;
  groups.forEach((l) => {
    const b = S.homeStatus[l.id] ? 0 : sums[l.id]?.myBalance || 0;
    net += b;
    if (b) groupsOpen++;
  });

  // Filtros
  const q = norm(S.home.q);
  const t = S.home.type;
  const filtered = S.lists.filter((l) => {
    const isExp = l.type === 'expenses';
    const type = l.type || 'shopping';
    const s = sums[l.id];
    if (['shopping', 'expenses', 'tasks'].includes(t) && type !== t) return false;
    if (t === 'pending' && (!s || (isExp ? !s.myBalance : !s.pending))) return false;
    if (q && !norm(l.name).includes(q)) return false;
    return true;
  });
  const filtering = q || t !== 'all';

  const row = (l) => {
    const s = sums[l.id];
    const st = S.homeStatus[l.id];
    const isExp = l.type === 'expenses';
    const isTasks = l.type === 'tasks';
    let meta = 'Abrir';
    let lead = `<span class="list-icon">${isExp ? icon.wallet : isTasks ? icon.tasks : icon.cart}</span>`;
    if (st) {
      meta = st === 'missing' ? 'Ya no existe' : 'Sin acceso';
    } else if (s && isExp) {
      meta = s.myBalance > 0 ? `Te deben ${money(s.myBalance / 100)}`
        : s.myBalance < 0 ? `Debes ${money(-s.myBalance / 100)}` : 'Estás al día';
      if (s.count) meta += ` · ${s.count} ${s.count === 1 ? 'gasto' : 'gastos'}`;
      lead = `<span class="list-icon balance ${s.myBalance > 0 ? 'pos' : s.myBalance < 0 ? 'neg' : ''}">${icon.wallet}</span>`;
    } else if (s && isTasks) {
      meta = !s.total ? 'Sin tareas'
        : s.pending ? [`${s.done} de ${s.total} hechas`, s.overdue && `${s.overdue} ${s.overdue === 1 ? 'vencida' : 'vencidas'}`, s.mine && `${s.mine} ${s.mine === 1 ? 'tuya' : 'tuyas'}`].filter(Boolean).join(' · ')
          : 'Todo hecho';
      lead = ring(pctOf(s.done, s.total), 44);
    } else if (s) {
      const total = s.total ?? s.pending;
      const bought = s.bought || 0;
      meta = !total ? 'Vacía'
        : s.pending ? `${bought} de ${total} comprados${s.pendingTotal ? ` · faltan ${money(s.pendingTotal)}` : ''}`
          : 'Todo comprado';
      lead = ring(pctOf(bought, total), 44);
    }
    return `
      <li><a class="list-row" href="#/l/${esc(l.id)}">
        ${lead}
        <span class="list-text"><strong>${esc(l.name)}</strong><span class="muted">${esc(meta)}</span></span>
        <span class="chev" aria-hidden="true">›</span>
      </a></li>`;
  };

  const tools = `
      <div class="tools">
        <button class="tool" data-act="new-list" data-type="shopping">
          <span class="tool-icon">${icon.cart}</span>
          <span class="tool-name">Lista de compras</span>
          <span class="tool-desc">Qué comprar, cuánto cuesta y dónde</span>
        </button>
        <button class="tool" data-act="new-list" data-type="expenses">
          <span class="tool-icon">${icon.wallet}</span>
          <span class="tool-name">Gastos compartidos</span>
          <span class="tool-desc">Quién pagó, cuánto y quién le debe a quién</span>
        </button>
        <button class="tool" data-act="new-list" data-type="tasks">
          <span class="tool-icon">${icon.tasks}</span>
          <span class="tool-name">Tareas</span>
          <span class="tool-desc">Quién hace qué y para cuándo</span>
        </button>
      </div>`;

  app.innerHTML = `
    <header class="topbar home">
      <div>
        <p class="eyebrow">Hola, ${esc(S.me)}</p>
        <h1>Mil Ideas</h1>
      </div>
      <div class="row">
        ${S.installPrompt ? '<button class="btn small" data-act="install">Instalar</button>' : ''}
        <button class="me-btn" data-act="profile" aria-label="Tu nombre y avatar">${avatarFor(S.me, S.avatar, 'big')}</button>
      </div>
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

      ${S.lists.length ? `
        <div class="widgets">
          ${shopping.length ? `
            <button class="widget ${t === 'shopping' ? 'on' : ''}" data-act="home-type" data-type="shopping">
              ${ring(pctOf(allBought, allItems), 52)}
              <span class="w-text">
                <span class="eyebrow">Por comprar</span>
                <span class="w-big">${pendItems ? money(pendMoney) : 'Nada'}</span>
                <span class="muted small">${pendItems ? `${pendItems} ${pendItems === 1 ? 'producto' : 'productos'} · ${listsPending} ${listsPending === 1 ? 'lista' : 'listas'}` : 'Todo comprado'}</span>
              </span>
            </button>` : ''}
          ${groups.length ? `
            <button class="widget ${t === 'expenses' ? 'on' : ''}" data-act="home-type" data-type="expenses">
              <span class="w-icon ${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${icon.wallet}</span>
              <span class="w-text">
                <span class="eyebrow">${net > 0 ? 'Te deben' : net < 0 ? 'Debes' : 'Tu saldo'}</span>
                <span class="w-big ${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${net ? money(Math.abs(net) / 100) : 'Al día'}</span>
                <span class="muted small">${groupsOpen ? `${groupsOpen} de ${groups.length} ${groups.length === 1 ? 'grupo' : 'grupos'} con saldo` : `${groups.length} ${groups.length === 1 ? 'grupo' : 'grupos'}`}</span>
              </span>
            </button>` : ''}
          ${taskLists.length ? `
            <button class="widget ${t === 'tasks' ? 'on' : ''}" data-act="home-type" data-type="tasks">
              ${ring(pctOf(tk.done, tk.total), 52)}
              <span class="w-text">
                <span class="eyebrow">Tareas</span>
                <span class="w-big">${tk.pending ? `${tk.pending} ${tk.pending === 1 ? 'pendiente' : 'pendientes'}` : 'Al día'}</span>
                <span class="muted small">${[tk.mine && `${tk.mine} ${tk.mine === 1 ? 'tuya' : 'tuyas'}`, tk.overdue && `<span class="neg">${tk.overdue} ${tk.overdue === 1 ? 'vencida' : 'vencidas'}</span>`].filter(Boolean).join(' · ') || `${tk.done} de ${tk.total} hechas`}</span>
              </span>
            </button>` : ''}
        </div>` : ''}

      ${S.lists.length ? '' : `
        ${S.store.mode === 'cloud' ? `
          <button class="card join-card" data-act="join">
            <span class="tool-icon">${icon.share}</span>
            <span class="w-text">
              <strong>¿Te invitaron a una lista?</strong>
              <span class="muted small">Unirme con el enlace que me enviaron</span>
            </span>
            <span class="chev" aria-hidden="true">›</span>
          </button>` : ''}
        <h2 class="section-title">Empieza con una herramienta</h2>${tools}`}

      ${S.lists.length ? `
        <div class="section-head">
          <h2 class="section-title">Mis listas y grupos</h2>
          ${S.store.mode === 'cloud' ? '<button class="link" data-act="join">Unirme con un enlace</button>' : ''}
        </div>
        ${S.lists.length > 2 || filtering ? `
          <label class="search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
            <input type="search" data-search="home" placeholder="Buscar listas y grupos" value="${esc(S.home.q)}" autocomplete="off" enterkeyhint="search" aria-label="Buscar listas y grupos">
          </label>
          <nav class="chips" aria-label="Filtrar">
            ${[['all', 'Todas'], ['shopping', 'Compras'], ['expenses', 'Gastos'], ['tasks', 'Tareas'], ['pending', 'Pendientes']].map(([k, label]) => `
              <button class="chip ${t === k ? 'on' : ''}" data-act="home-type" data-type="${k}">${label}</button>`).join('')}
          </nav>` : ''}
        ${filtered.length ? `<ul class="lists">${filtered.map(row).join('')}</ul>` : `
          <div class="empty">
            <p>${q ? `Nada coincide con “${esc(S.home.q)}”.` : 'No hay nada con ese filtro.'}</p>
            <button class="link" data-act="home-clear">Quitar filtros</button>
          </div>`}

        <h2 class="section-title">Crear nueva</h2>
        ${tools}` : ''}
    </main>`;
}

/* ----------------------------------------------------------- lista de compras --- */

function stopWatching() {
  if (S.unwatch) { S.unwatch(); S.unwatch = null; }
}

function openList(id, { force = false } = {}) {
  stopHomeWatch();
  if (!force && S.view?.id === id && (S.unwatch || S.view.creating)) return renderList();
  stopWatching();
  S.filter = 'all';
  S.q = '';
  S.person = 'all';
  S.period = 'all';
  S.taskFilter = 'all';
  const token = {};
  S.openToken = token;
  // Hasta que lleguen los datos reales solo se muestra el nombre (nunca contenido a medias).
  const creating = S.creating.get(id);
  S.view = {
    id,
    list: null,
    title: S.lists.find((l) => l.id === id)?.name,
    items: [],
    expenses: [],
    tasks: [],
    members: [],
    loading: true,
    creating: Boolean(creating && navigator.onLine),
  };
  renderList();
  // Recién creada: esperar a que el servidor confirme, así ya soy miembro al escucharla.
  // Sin conexión se escucha enseguida (los datos están en el teléfono).
  if (S.view.creating) {
    Promise.race([creating, new Promise((r) => setTimeout(r, 20000))])
      .then(() => { if (S.openToken === token) startWatching(id); });
  } else {
    startWatching(id);
  }
}

function startWatching(id) {
  S.unwatch = S.store.watchList(id, (snap) => {
    if (S.view?.id !== id) return;
    if (snap.denied) return onDenied(id);
    if (!snap.fromCache) deniedRetries.delete(id);
    S.view = { id, ...snap, loading: false };
    if (snap.list) {
      upsertMyList(id, snap.list.name, snap.list.type);
      saveSummary(id, snap);
      if (!snap.fromCache) ls.del(`mi.invite.${id}`);
      // Mantener mi nombre y mi avatar al día en la lista de miembros.
      const mine = snap.members.find((m) => m.uid === S.store.uid);
      if (S.store.mode === 'cloud' && mine && (mine.name !== S.me || (S.avatar && mine.avatar !== S.avatar)) && !snap.fromCache) S.store.setMyName(id, S.me, S.avatar);
    }
    renderList();
  });
}

// No soy miembro: si tengo un código de invitación, me uno; si no, aviso.
const deniedRetries = new Map(); // listId -> intentos

async function onDenied(id) {
  stopWatching();
  const code = ls.get(`mi.invite.${id}`, null);
  // Una lista que ya era mía (p. ej. recién creada o al volver la señal) puede dar
  // "sin acceso" un instante, mientras el servidor procesa los cambios: se reintenta.
  const tries = deniedRetries.get(id) || 0;
  if (!code && S.lists.some((l) => l.id === id) && tries < 2) {
    deniedRetries.set(id, tries + 1);
    setTimeout(() => { if (S.view?.id === id) openList(id, { force: true }); }, 1500 * (tries + 1));
    return;
  }
  deniedRetries.delete(id);
  if (!code) {
    S.view = { id, list: null, items: [], members: [], denied: true };
    return renderList();
  }
  S.view = { id, list: null, items: [], members: [], joining: true };
  renderList();
  try {
    await S.store.join(id, code, S.me, S.avatar);
    ls.del(`mi.invite.${id}`);
    toast('¡Listo, te uniste!');
    if (S.view?.id === id) openList(id, { force: true });
  } catch (err) {
    console.error(err);
    ls.del(`mi.invite.${id}`);
    if (S.view?.id !== id) return;
    S.view = { id, list: null, items: [], members: [], denied: true, badInvite: navigator.onLine };
    if (!navigator.onLine) {
      ls.set(`mi.invite.${id}`, code); // reintentar cuando haya señal
      S.view = { id, list: null, items: [], members: [], offlineJoin: true };
    }
    renderList();
  }
}

const isOwner = () => S.store.mode === 'local' || S.view?.list?.owner === S.store.uid;

function saveSummary(id, snap) {
  const all = ls.get('mi.summaries', {});
  if (snap.list.type === 'tasks') {
    all[id] = taskStats(snap.tasks, S.store.uid, today());
  } else if (snap.list.type === 'expenses') {
    all[id] = {
      myBalance: balances(snap.expenses).get(S.store.uid) || 0,
      count: snap.expenses.filter((e) => e.kind !== 'settlement').length,
    };
  } else {
    const pending = snap.items.filter((i) => !i.bought);
    all[id] = {
      pending: pending.length,
      pendingTotal: pending.reduce((s, i) => s + subtotal(i), 0),
      total: snap.items.length,
      bought: snap.items.length - pending.length,
    };
  }
  ls.set('mi.summaries', all);
}

const isExpenses = () => S.view?.list?.type === 'expenses';
const isTasks = () => S.view?.list?.type === 'tasks';
const noun = () => (isExpenses() ? 'grupo' : 'lista');

function renderList() {
  const f = captureFocus();
  paintList();
  restoreFocus(f);
}

function paintList() {
  const v = S.view;
  if (!v) return;

  if (v.missing || v.denied) {
    const known = S.lists.some((l) => l.id === v.id);
    app.innerHTML = `
      ${listHeader(v.missing ? 'Lista no encontrada' : 'Sin acceso', false)}
      <main class="content"><div class="empty">
        <p>${v.missing ? 'Esta lista no existe o fue eliminada.'
    : v.badInvite ? 'Este enlace de invitación ya no es válido.'
      : 'No tienes acceso a esta lista.'}</p>
        ${v.denied ? '<p class="muted">Pide a alguien de la lista que te envíe un enlace nuevo. Si te quitaron de la lista o la eliminaron, ya no puedes entrar.</p>' : ''}
        ${known ? '<button class="btn" data-act="forget">Quitarla de mis listas</button>' : '<button class="btn" data-act="home">Ir al inicio</button>'}
      </div></main>`;
    return;
  }
  if (v.joining || v.offlineJoin) {
    app.innerHTML = `
      ${listHeader('Uniéndote…', false)}
      <main class="content"><div class="empty">
        <p class="muted">${v.offlineJoin ? 'Sin conexión. Te unirás a la lista cuando vuelva la señal.' : 'Uniéndote a la lista…'}</p>
      </div></main>`;
    return;
  }
  if (!v.list) {
    app.innerHTML = `
      ${listHeader(v.title || 'Cargando…', false)}
      <main class="content"><div class="empty">
        <p class="muted">${v.creating ? 'Creando…' : navigator.onLine ? 'Cargando…' : 'Sin conexión. Se cargará cuando vuelva la señal.'}</p>
      </div></main>`;
    return;
  }

  if (v.list.type === 'expenses') return renderExpenses();
  if (v.list.type === 'tasks') return renderTasks();

  const items = v.items;
  // Lugares: los principales y también los otros anotados en cada producto.
  const places = [...new Set(items.flatMap(placesOf).filter(Boolean))].sort(byName);
  const hasNoPlace = items.some((i) => !i.place);
  if (S.filter !== 'all' && !(S.filter === '' ? hasNoPlace : places.includes(S.filter))) S.filter = 'all';

  // El lugar elegido define el resumen; la búsqueda solo filtra lo que se muestra.
  // Al filtrar por un lugar se incluyen los productos que también se pueden comprar ahí.
  const scoped = items.filter((i) => S.filter === 'all' || atPlace(i, S.filter));
  const q = norm(S.q);
  const matches = (i) => !q || norm(i.name).includes(q) || norm(i.place).includes(q);
  const visible = scoped.filter(matches);
  const scopedPending = scoped.filter((i) => !i.bought);
  const scopedBought = scoped.filter((i) => i.bought);
  const pending = visible.filter((i) => !i.bought);
  const bought = visible.filter((i) => i.bought);
  const pendingTotal = scopedPending.reduce((s, i) => s + lineTotal(i), 0);
  const boughtTotal = scopedBought.reduce((s, i) => s + lineTotal(i), 0);
  const noPrice = scopedPending.filter((i) => unitPrice(i) == null).length;
  const progress = pctOf(scopedBought.length, scoped.length);

  // Productos pendientes repetidos (mismo nombre, sin importar mayúsculas, tildes ni plural).
  const dups = duplicates(items);
  const dupIds = new Set([...dups.values()].flat().map((i) => i.id));
  const row = (i) => itemRow(i, dupIds.has(i.id));

  // Avance por lugar (sobre todos los productos de ese lugar).
  const placeStats = new Map();
  items.forEach((i) => {
    const k = i.place || '';
    const st = placeStats.get(k) || { total: 0, bought: 0 };
    st.total++;
    if (i.bought) st.bought++;
    placeStats.set(k, st);
  });
  const statText = (k) => { const st = placeStats.get(k); return st ? `${st.bought}/${st.total}` : ''; };
  // En los filtros: cuántos productos se pueden comprar en cada lugar (principal u otro).
  const chipText = (k) => {
    const all = items.filter((i) => atPlace(i, k));
    return `${all.filter((i) => i.bought).length}/${all.length}`;
  };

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
      ${places.map((p) => `<button class="chip ${S.filter === p ? 'on' : ''}" data-act="filter" data-place="${esc(p)}">${placeLabel(p)} <span class="chip-count">${chipText(p)}</span></button>`).join('')}
      ${hasNoPlace ? `<button class="chip ${S.filter === '' ? 'on' : ''}" data-act="filter" data-place="">Sin lugar <span class="chip-count">${statText('')}</span></button>` : ''}
    </nav>` : '';

  app.innerHTML = `
    ${listHeader(v.list.name, true)}
    <main class="content list-content">
      <section class="summary card">
        <div class="summary-ring">
          ${ring(progress, 76)}
          <div class="summary-ring-text">
            <p class="eyebrow">${progress == null ? 'Sin productos' : progress === 100 ? '¡Completado!' : `${scopedBought.length} de ${scoped.length} comprados`}${S.filter !== 'all' ? ` · ${esc(S.filter || 'Sin lugar')}` : ''}</p>
            <p class="big">${money(pendingTotal)}</p>
            <p class="muted small">por comprar${scopedPending.length ? ` · ${scopedPending.length} ${scopedPending.length === 1 ? 'producto' : 'productos'}` : ''}${scopedBought.length ? ` · ${money(boughtTotal)} en el carrito` : ''}</p>
          </div>
        </div>
        ${noPrice ? `<p class="muted small">${noPrice} sin precio, no incluidos en el total</p>` : ''}
      </section>

      ${S.store.mode === 'cloud' ? membersRow(v.members) : ''}

      ${dups.size ? `
        <section class="card dup-card" role="status">
          <span class="dup-icon" aria-hidden="true">${icon.copy}</span>
          <p><strong>${dups.size === 1 ? 'Hay un producto repetido' : `Hay ${dups.size} productos repetidos`}:</strong>
            ${[...dups.entries()].map(([k, list]) => `<button class="link" data-act="dup-search" data-q="${esc(k)}">${esc(list[0].name)} ×${list.length}</button>`).join(' ')}</p>
        </section>` : ''}

      ${items.length >= 6 || S.q ? `
        <label class="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
          <input type="search" data-search="items" placeholder="Buscar producto o lugar" value="${esc(S.q)}" autocomplete="off" enterkeyhint="search" aria-label="Buscar producto">
        </label>` : ''}

      ${chips}

      ${!items.length ? `
        <div class="empty">
          <p>La lista está vacía.</p>
          <p class="muted">Agrega lo que hay que comprar, el precio y dónde.</p>
        </div>` : ''}

      ${items.length && q && !visible.length ? `
        <div class="empty">
          <p>Ningún producto coincide con “${esc(S.q)}”.</p>
          <button class="link" data-act="clear-search">Borrar búsqueda</button>
        </div>` : ''}

      ${groupKeys.map((k) => {
        const g = groups.get(k);
        const t = g.reduce((s, i) => s + subtotal(i), 0);
        return `
          <section class="group">
            ${S.filter === 'all' ? `<h3 class="group-title">${placeEmoji(k) ? `<span class="place-emoji" aria-hidden="true">${placeEmoji(k)}</span>` : icon.pin}<span>${esc(k || 'Sin lugar')}</span><span class="group-progress">${ring(pctOf(placeStats.get(k).bought, placeStats.get(k).total), 18, false)}${statText(k)}</span>${t ? `<span class="muted">${money(t)}</span>` : ''}</h3>` : ''}
            <ul class="items">${g.map(row).join('')}</ul>
          </section>`;
      }).join('')}

      ${!q && pending.length === 0 && bought.length > 0 ? '<p class="all-done">¡Listo! Ya tienen todo.</p>' : ''}

      ${bought.length ? `
        <section class="group bought">
          <h3 class="group-title">${icon.check}<span>En el carrito</span><span class="muted">${bought.length}</span></h3>
          <ul class="items">${bought.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).map(row).join('')}</ul>
          <button class="link danger" data-act="clear-bought">Quitar comprados de la lista</button>
        </section>` : ''}
    </main>
    <button class="fab" data-act="add">${icon.plus}<span>Agregar</span></button>`;
}

const initials = (name) => (name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

// Avatares de animalitos: clave guardada -> emoji y color de fondo.
const AVATARS = {
  fox: ['🦊', '#ffe0cc'], panda: ['🐼', '#e6e6e6'], koala: ['🐨', '#dfe6ee'], lion: ['🦁', '#ffeab8'],
  frog: ['🐸', '#d7f0c8'], octopus: ['🐙', '#ffd6e0'], cat: ['🐱', '#fff0c7'], dog: ['🐶', '#f1e2d0'],
  rabbit: ['🐰', '#f6e1ef'], bear: ['🐻', '#ecdccb'], tiger: ['🐯', '#ffe3b8'], penguin: ['🐧', '#d9e9f7'],
  owl: ['🦉', '#eadfd3'], unicorn: ['🦄', '#eee0fb'], monkey: ['🐵', '#f3e3cf'], chick: ['🐥', '#fff4bf'],
  whale: ['🐳', '#d3ecf8'], turtle: ['🐢', '#d8efd9'], hedgehog: ['🦔', '#eee4d8'], pig: ['🐷', '#ffe0e6'],
};
const AVATAR_KEYS = Object.keys(AVATARS);
const randomAvatar = () => AVATAR_KEYS[Math.floor(Math.random() * AVATAR_KEYS.length)];

// Avatar de una persona: su animalito o, si no eligió, sus iniciales.
function avatarFor(name, key, cls = '') {
  const a = AVATARS[key];
  if (a) return `<span class="avatar animal ${cls}" style="--av:${a[1]}" title="${esc(name || '')}">${a[0]}</span>`;
  return `<span class="avatar ${cls}" title="${esc(name || '')}">${esc(initials(name))}</span>`;
}
// Avatar de un miembro de la lista abierta (el mío sale de este teléfono).
function memberAvatar(uid, name, cls = '') {
  if (uid === S.store.uid) return avatarFor(S.me, S.avatar, cls);
  const m = S.view?.members?.find((x) => x.uid === uid);
  return avatarFor(m?.name || name, m?.avatar, cls);
}

function avatarPicker(chosen) {
  return `
    <div class="avatar-picker" role="radiogroup" aria-label="Elige tu avatar">
      ${AVATAR_KEYS.map((k) => `
        <button type="button" role="radio" aria-checked="${k === chosen}" class="pick ${k === chosen ? 'on' : ''}" data-avatar="${k}" style="--av:${AVATARS[k][1]}">${AVATARS[k][0]}</button>`).join('')}
    </div>`;
}
function mountAvatarPicker(root, onPick) {
  root.querySelectorAll('[data-avatar]').forEach((b) => b.addEventListener('click', () => {
    root.querySelectorAll('[data-avatar]').forEach((x) => { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
    b.classList.add('on');
    b.setAttribute('aria-checked', 'true');
    onPick(b.dataset.avatar);
  }));
}

function membersRow(members) {
  const shown = members.slice().sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)).slice(0, 5);
  return `
    <button class="members-row" data-act="members">
      <span class="avatars">${shown.map((m) => memberAvatar(m.uid, m.name)).join('')}</span>
      <span class="members-text">${members.length === 1 ? 'Solo tú' : `${members.length} miembros`}</span>
      <span class="link">${members.length === 1 ? 'Invitar' : 'Ver'}</span>
    </button>`;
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

const MAX_OTHERS = 6;

// Lugares donde se puede comprar un producto: el principal y los otros.
const placesOf = (i) => [i.place || '', ...(i.others || []).map((o) => o.place).filter(Boolean)];
const atPlace = (i, place) => (place === '' ? !i.place : placesOf(i).includes(place));
// Precio unitario en un lugar (null si no se anotó).
function priceAt(i, place) {
  if ((i.place || '') === place) return i.price ?? null;
  return (i.others || []).find((o) => o.place === place)?.price ?? null;
}
// La opción más barata entre todos los lugares con precio.
function bestOption(i) {
  return [{ place: i.place || '', price: i.price }, ...(i.others || [])]
    .filter((o) => o.price != null && o.place)
    .reduce((a, b) => (!a || b.price < a.price ? b : a), null);
}
// Lugar del filtro activo, si es un lugar concreto.
const herePlace = () => (S.filter !== 'all' && S.filter !== '' ? S.filter : null);
// Precio unitario que se usa en pantalla: el del lugar filtrado o el principal.
const unitPrice = (i) => (herePlace() ? priceAt(i, herePlace()) : i.price ?? null);
const lineTotal = (i) => { const u = unitPrice(i); return u == null ? 0 : u * (i.qty || 1); };

// El lugar alternativo más barato que el elegido (o null).
function cheaperOption(i) {
  const opts = (i.others || []).filter((o) => o.price != null && o.place);
  if (!opts.length) return null;
  const best = opts.reduce((a, b) => (b.price < a.price ? b : a));
  return i.price == null || best.price < i.price ? best : null;
}

function itemRow(i, repeated = false) {
  const details = [];
  if (repeated) details.push('<span class="dup-badge">Repetido</span>');
  const here = herePlace();
  const unit = unitPrice(i);
  if (i.qty && i.qty !== 1) details.push(`${qtyText(i.qty)} ×${unit != null ? ` ${money(unit)}` : ''}`);
  if (i.bought && i.place && S.filter === 'all') details.push(esc(i.place));
  if (here && !i.bought && i.others?.length) {
    // Filtrando por un lugar: comparar el precio de aquí con el mejor.
    const best = bestOption(i);
    if (unit == null) details.push('<span class="muted">Sin precio aquí</span>');
    if (best && best.place !== here && (unit == null || best.price < unit)) {
      details.push(`<span class="pricier">Más barato en ${placeLabel(best.place)}: ${money(best.price)}</span>`);
    } else if (best && best.place === here) {
      details.push('<span class="cheaper">Mejor precio</span>');
    }
  } else if (!i.bought && i.others?.length) {
    const c = cheaperOption(i);
    details.push(c
      ? `<span class="cheaper">Más barato en ${placeLabel(c.place)}: ${money(c.price)}</span>`
      : `+${i.others.length} ${i.others.length === 1 ? 'lugar' : 'lugares'}`);
  }
  const who = i.bought ? (i.boughtBy ? `lo compró ${i.boughtBy}` : '') : (i.addedBy && i.addedBy !== S.me ? i.addedBy : '');
  if (who) details.push(esc(who));
  return `
    <li class="item ${i.bought ? 'done' : ''}">
      <button class="check" data-act="toggle" data-id="${esc(i.id)}" aria-pressed="${i.bought ? 'true' : 'false'}" aria-label="${i.bought ? 'Marcar como pendiente' : 'Marcar como comprado'}: ${esc(i.name)}">${icon.check}</button>
      <button class="item-body" data-act="edit" data-id="${esc(i.id)}">
        <span class="item-name">${productEmoji(i.name) ? `<span class="item-emoji" aria-hidden="true">${productEmoji(i.name)}</span>` : ''}${esc(i.name)}</span>
        ${details.length ? `<span class="item-meta">${details.join(' · ')}</span>` : ''}
      </button>
      <span class="item-price">${unit != null ? money(lineTotal(i)) : '<span class="muted">—</span>'}</span>
    </li>`;
}

/* ------------------------------------------------------------------ tareas --- */

function renderTasks() {
  const v = S.view;
  const me = S.store.uid;
  const day = today();
  const names = new Map(v.members.map((m) => [m.uid, m.name]));
  const memberIds = new Set(v.members.map((m) => m.uid));
  const assigneeName = (x) => (x.assignee === me ? 'Tú' : names.get(x.assignee) || x.assigneeName || 'Alguien');
  const st = taskStats(v.tasks, me, day);
  const pct = pctOf(st.done, st.total);

  // Filtros
  const q = norm(S.q);
  const counts = {
    all: st.pending,
    mine: st.mine,
    unassigned: v.tasks.filter((x) => !x.done && !x.assignee).length,
    overdue: st.overdue,
  };
  const pass = (x) => {
    if (S.taskFilter === 'mine' && x.assignee !== me) return false;
    if (S.taskFilter === 'unassigned' && x.assignee) return false;
    if (S.taskFilter === 'overdue' && dueBucket(x, day) !== 'overdue') return false;
    if (q && !norm(`${x.title} ${x.notes} ${x.assignee ? assigneeName(x) : ''}`).includes(q)) return false;
    return true;
  };
  const shown = v.tasks.filter(pass);
  const pending = shown.filter((x) => !x.done).sort(sortTasks);
  const done = shown.filter((x) => x.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  const buckets = [
    ['overdue', 'Vencidas', icon.clock],
    ['today', 'Hoy', icon.clock],
    ['upcoming', 'Próximas', icon.clock],
    ['none', 'Sin fecha', icon.tasks],
  ].map(([k, label, ic]) => [k, label, ic, pending.filter((x) => dueBucket(x, day) === k)]).filter((b) => b[3].length);
  const filtering = q || S.taskFilter !== 'all';

  const row = (x) => {
    const bucket = dueBucket(x, day);
    const meta = [];
    if (x.done) {
      meta.push(`Hecha${x.doneBy ? ` por ${esc(x.doneBy === S.me ? 'ti' : x.doneBy)}` : ''}`);
    } else if (x.due) {
      meta.push(`<span class="due ${bucket}">${esc(dueText(x.due, day))}</span>`);
    }
    if (x.assignee && !x.done) meta.push(esc(assigneeName(x)) + (memberIds.has(x.assignee) ? '' : ' <span class="muted">(salió)</span>'));
    if (x.notes) meta.push(`<span class="has-note">${icon.note}</span>`);
    return `
      <li class="item task ${x.done ? 'done' : ''} ${x.important && !x.done ? 'important' : ''}">
        <button class="check" data-act="toggle-task" data-id="${esc(x.id)}" aria-pressed="${x.done}" aria-label="${x.done ? 'Marcar como pendiente' : 'Marcar como hecha'}: ${esc(x.title)}">${icon.check}</button>
        <button class="item-body" data-act="edit-task" data-id="${esc(x.id)}">
          <span class="item-name">${x.important && !x.done ? `<span class="star">${icon.star}</span>` : ''}${esc(x.title)}</span>
          ${meta.length ? `<span class="item-meta">${meta.join(' · ')}</span>` : ''}
        </button>
        ${x.assignee && !x.done ? memberAvatar(x.assignee, assigneeName(x), x.assignee === me ? 'me' : '') : ''}
      </li>`;
  };

  app.innerHTML = `
    ${listHeader(v.list.name, true)}
    <main class="content list-content">
      <section class="summary card">
        <div class="summary-ring">
          ${ring(pct, 76)}
          <div class="summary-ring-text">
            <p class="eyebrow">${pct == null ? 'Sin tareas' : pct === 100 ? '¡Todo hecho!' : `${st.done} de ${st.total} hechas`}</p>
            <p class="big">${st.pending} ${st.pending === 1 ? 'pendiente' : 'pendientes'}</p>
            <p class="muted small">${[
    st.overdue && `<span class="neg">${st.overdue} ${st.overdue === 1 ? 'vencida' : 'vencidas'}</span>`,
    st.dueToday && `${st.dueToday} para hoy`,
    st.mine && `${st.mine} ${st.mine === 1 ? 'tuya' : 'tuyas'}`,
  ].filter(Boolean).join(' · ') || (st.total ? 'Nada vencido' : 'Agrega la primera')}</p>
          </div>
        </div>
      </section>

      ${S.store.mode === 'cloud' ? membersRow(v.members) : ''}

      ${v.tasks.length >= 6 || S.q ? `
        <label class="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
          <input type="search" data-search="tasks" placeholder="Buscar tarea, nota o persona" value="${esc(S.q)}" autocomplete="off" enterkeyhint="search" aria-label="Buscar tarea">
        </label>` : ''}

      ${v.tasks.length ? `
        <nav class="chips" aria-label="Filtrar tareas">
          ${[['all', 'Todas'], ['mine', 'Mías'], ['unassigned', 'Sin asignar'], ['overdue', 'Vencidas']]
    .filter(([k]) => k === 'all' || counts[k] || S.taskFilter === k)
    .map(([k, label]) => `<button class="chip ${S.taskFilter === k ? 'on' : ''}" data-act="task-filter" data-f="${k}">${label} <span class="chip-count">${counts[k]}</span></button>`).join('')}
        </nav>` : ''}

      ${!v.tasks.length ? `
        <div class="empty">
          <p>Aún no hay tareas.</p>
          <p class="muted">Agrega qué hay que hacer, para cuándo y quién se encarga.</p>
        </div>` : ''}

      ${v.tasks.length && !shown.length ? `
        <div class="empty">
          <p>Ninguna tarea coincide con el filtro.</p>
          <button class="link" data-act="clear-search">Quitar filtros</button>
        </div>` : ''}

      ${buckets.map(([k, label, ic, list]) => `
        <section class="group">
          <h3 class="group-title ${k === 'overdue' ? 'neg' : ''}">${ic}<span>${label}</span><span class="muted">${list.length}</span></h3>
          <ul class="items">${list.map(row).join('')}</ul>
        </section>`).join('')}

      ${!filtering && st.total && !st.pending ? '<p class="all-done">¡Todo hecho! Buen trabajo.</p>' : ''}

      ${done.length ? `
        <section class="group bought">
          <h3 class="group-title">${icon.check}<span>Hechas</span><span class="muted">${done.length}</span></h3>
          <ul class="items">${done.map(row).join('')}</ul>
          <button class="link danger" data-act="clear-done">Quitar hechas de la lista</button>
        </section>` : ''}
    </main>
    <button class="fab" data-act="add">${icon.plus}<span>Agregar tarea</span></button>`;
}

function taskSheet(x) {
  const v = S.view;
  const isNew = !x;
  const day = today();
  const opts = personOptions(v, x?.assignee ? [x.assignee] : []);
  let assignee = x?.assignee ?? ls.get('mi.lastAssignee', '');
  if (assignee && !opts.some((o) => o.uid === assignee)) assignee = '';
  let due = x?.due ?? '';
  let important = x?.important ?? false;

  openSheet(`
    <form class="sheet-form" novalidate>
      <h2>${isNew ? 'Agregar tarea' : 'Editar tarea'}</h2>
      <label class="field">
        <span>Tarea</span>
        <input name="tarea" maxlength="120" autocomplete="off" placeholder="Ej: Pagar la luz, Llevar el auto al taller" enterkeyhint="done" value="${esc(x?.title)}">
      </label>
      <div class="field">
        <span>Quién se encarga</span>
        <div class="chips tight" data-group="assignee">
          <button type="button" class="chip" data-uid="">Nadie</button>
          ${opts.map((o) => `<button type="button" class="chip" data-uid="${esc(o.uid)}">${esc(o.name)}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <span>Para cuándo</span>
        <div class="chips tight" data-group="due">
          <button type="button" class="chip" data-due="">Sin fecha</button>
          <button type="button" class="chip" data-due="${day}">Hoy</button>
          <button type="button" class="chip" data-due="${addDays(day, 1)}">Mañana</button>
          <button type="button" class="chip" data-due="${addDays(day, 7)}">En una semana</button>
        </div>
        <input name="due" type="date" value="${esc(due)}" aria-label="Fecha límite">
      </div>
      <button type="button" class="chip toggle" data-important>${icon.star} Importante</button>
      <label class="field">
        <span>Notas <span class="muted">(opcional)</span></span>
        <textarea name="notes" maxlength="500" rows="2" placeholder="Detalles, dirección, teléfono…">${esc(x?.notes)}</textarea>
      </label>
      <p class="form-error" aria-live="polite"></p>
      <div class="actions">
        ${isNew ? '<button type="button" class="btn" data-done>Listo</button>' : '<button type="button" class="btn danger-ghost" data-delete>Eliminar</button>'}
        <button type="submit" class="btn primary">${isNew ? 'Agregar' : 'Guardar'}</button>
      </div>
    </form>`, (sheet) => {
    const form = $('form', sheet);
    const err = $('.form-error', sheet);
    const aChips = sheet.querySelectorAll('[data-group="assignee"] .chip');
    const dChips = sheet.querySelectorAll('[data-group="due"] .chip');
    const imp = $('[data-important]', sheet);
    const refresh = () => {
      aChips.forEach((c) => c.classList.toggle('on', c.dataset.uid === assignee));
      dChips.forEach((c) => c.classList.toggle('on', c.dataset.due === due));
      form.due.value = due;
      imp.classList.toggle('on', important);
      imp.setAttribute('aria-pressed', String(important));
    };
    aChips.forEach((c) => c.addEventListener('click', () => { assignee = c.dataset.uid; refresh(); }));
    dChips.forEach((c) => c.addEventListener('click', () => { due = c.dataset.due; refresh(); }));
    form.due.addEventListener('change', () => { due = form.due.value; refresh(); });
    imp.addEventListener('click', () => { important = !important; refresh(); });
    refresh();
    if (isNew) setTimeout(() => form.tarea.focus(), 60);

    // "Listo": si quedó una tarea escrita, se agrega antes de cerrar.
    let closeAfter = false;
    $('[data-done]', sheet)?.addEventListener('click', () => {
      if (!form.tarea.value.trim()) return closeSheet();
      closeAfter = true;
      form.requestSubmit();
      closeAfter = false;
    });

    $('[data-delete]', sheet)?.addEventListener('click', () => {
      S.store.deleteTask(v.id, x.id);
      closeSheet();
      toast(`Se eliminó “${x.title}”`);
    });

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const title = form.tarea.value.trim().slice(0, 120);
      if (!title) { err.textContent = 'Escribe qué hay que hacer.'; form.tarea.focus(); return; }
      err.textContent = '';
      const dueVal = /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : '';
      const fields = {
        title,
        notes: form.notes.value.trim().slice(0, 500),
        assignee,
        assigneeName: assignee ? namesFor(v, [assignee])[assignee] : '',
        due: dueVal,
        important,
      };
      if (isNew) {
        ls.set('mi.lastAssignee', assignee);
        S.store.putTask(v.id, newId(10), {
          ...fields, done: false, doneBy: '', doneAt: 0, createdBy: S.me, createdAt: Date.now(),
        });
        toast(`Se agregó “${title}”`);
        if (closeAfter) { closeSheet(); return; }
        // Seguir agregando: se mantienen persona y fecha.
        form.tarea.value = '';
        form.notes.value = '';
        important = false;
        refresh();
        form.tarea.focus();
      } else {
        S.store.putTask(v.id, x.id, fields);
        closeSheet();
      }
    });
  });
}

function clearDone() {
  const v = S.view;
  const ids = v.tasks.filter((x) => x.done).map((x) => x.id);
  if (!ids.length) return;
  if (!confirm(`¿Quitar ${ids.length} ${ids.length === 1 ? 'tarea hecha' : 'tareas hechas'} de la lista?`)) return;
  S.store.clearDone(v.id, ids);
  toast('Se quitaron las hechas');
}

/* --------------------------------------------------------- gastos compartidos --- */

// Nombres de todos los que aparecen en el grupo (incluye a quienes ya salieron).
function peopleNames(v) {
  const names = new Map();
  v.expenses.forEach((e) => Object.entries(e.names || {}).forEach(([uid, n]) => names.set(uid, n)));
  v.members.forEach((m) => names.set(m.uid, m.name));
  return names;
}

function expenseDateLabel(d) {
  if (d === today()) return 'Hoy';
  const [y, m, day] = d.split('-').map(Number);
  const date = new Date(y, m - 1, day);
  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  if (date.toDateString() === yest.toDateString()) return 'Ayer';
  const opts = { weekday: 'long', day: 'numeric', month: 'short' };
  if (y !== new Date().getFullYear()) opts.year = 'numeric';
  return new Intl.DateTimeFormat('es', opts).format(date);
}

function renderExpenses() {
  const v = S.view;
  const me = S.store.uid;
  const names = peopleNames(v);
  const memberIds = new Set(v.members.map((m) => m.uid));
  const who = (uid) => (uid === me ? 'Tú' : esc(names.get(uid) || 'Alguien') + (memberIds.has(uid) ? '' : ' <span class="muted">(salió)</span>'));
  const bal = balances(v.expenses);
  const myBal = bal.get(me) || 0;
  const plan = settleUp(bal);
  const total = totalSpent(v.expenses);

  const people = [...new Set([...v.members.map((m) => m.uid), ...bal.keys()])]
    .filter((uid) => memberIds.has(uid) || bal.get(uid))
    .sort((a, b) => (bal.get(b) || 0) - (bal.get(a) || 0));

  // Filtros: búsqueda, persona y mes. Los saldos siempre se calculan con todo.
  const months = [...new Set(v.expenses.map((e) => e.date.slice(0, 7)))].sort().reverse();
  if (S.period !== 'all' && !months.includes(S.period)) S.period = 'all';
  const filterPeople = personOptions(v, [...bal.keys()]);
  if (S.person !== 'all' && !filterPeople.some((o) => o.uid === S.person)) S.person = 'all';
  const q = norm(S.q);
  const filtered = v.expenses.filter((e) => {
    if (S.period !== 'all' && !e.date.startsWith(S.period)) return false;
    if (S.person !== 'all' && e.paidBy !== S.person && !e.split.includes(S.person)) return false;
    if (q) {
      const hay = norm([e.description, names.get(e.paidBy), ...e.split.map((u) => names.get(u))].join(' '));
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const filtering = q || S.person !== 'all' || S.period !== 'all';
  const filteredSpent = totalSpent(filtered);
  const filteredMine = filtered.reduce((s, e) => s + myShare(e, me), 0);
  const monthLabel = (ym) => {
    const [y, m] = ym.split('-').map(Number);
    const opts = { month: 'long' };
    if (y !== new Date().getFullYear()) opts.year = 'numeric';
    return new Intl.DateTimeFormat('es', opts).format(new Date(y, m - 1, 1));
  };

  // Widget "Quién pagó" (sobre los gastos filtrados, sin contar pagos entre miembros).
  const paidBy = new Map();
  filtered.filter((e) => e.kind !== 'settlement').forEach((e) => paidBy.set(e.paidBy, (paidBy.get(e.paidBy) || 0) + toCents(e.amount)));
  const paidRows = [...paidBy.entries()].sort((a, b) => b[1] - a[1]);
  const paidMax = paidRows[0]?.[1] || 1;

  // Gastos agrupados por fecha (más recientes primero).
  const sorted = filtered.slice().sort((a, b) => (
    b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0)
  ));
  const byDate = new Map();
  sorted.forEach((e) => {
    if (!byDate.has(e.date)) byDate.set(e.date, []);
    byDate.get(e.date).push(e);
  });

  const settleText = (from, to) => {
    if (from === me) return `Le pagas a <strong>${who(to)}</strong>`;
    if (to === me) return `<strong>${who(from)}</strong> te paga`;
    return `<strong>${who(from)}</strong> le paga a <strong>${who(to)}</strong>`;
  };

  const expenseRow = (e) => {
    if (e.kind === 'settlement') {
      const to = e.split[0];
      const text = e.paidBy === me ? `Le pagaste a ${who(to)}` : to === me ? `${who(e.paidBy)} te pagó` : `${who(e.paidBy)} le pagó a ${who(to)}`;
      return `
        <li class="item expense settlement">
          <span class="exp-icon">${icon.swap}</span>
          <button class="item-body" data-act="edit-expense" data-id="${esc(e.id)}">
            <span class="item-name">${text}</span>
            <span class="item-meta">Pago</span>
          </button>
          <span class="item-price">${money(e.amount)}</span>
        </li>`;
    }
    const n = e.split.length;
    const everyone = n === v.members.length && e.split.every((u) => memberIds.has(u));
    const mine = myShare(e, me);
    let effect = '';
    if (e.paidBy === me) {
      const lent = toCents(e.amount) - mine;
      effect = lent > 0 ? `<span class="pos">prestaste ${money(lent / 100)}</span>` : '';
    } else if (mine) {
      effect = `<span class="neg">te toca ${money(mine / 100)}</span>`;
    }
    return `
      <li class="item expense">
        <span class="exp-icon">${icon.receipt}</span>
        <button class="item-body" data-act="edit-expense" data-id="${esc(e.id)}">
          <span class="item-name">${esc(e.description || 'Gasto')}</span>
          <span class="item-meta">${e.paidBy === me ? 'Pagaste' : `Pagó ${who(e.paidBy)}`} · ${everyone ? 'entre todos' : n === 1 ? `solo ${e.split[0] === me ? 'tú' : who(e.split[0])}` : `entre ${n}`}</span>
        </button>
        <span class="item-price stacked">${money(e.amount)}${effect ? `<small>${effect}</small>` : ''}</span>
      </li>`;
  };

  const balClass = myBal > 0 ? 'pos' : myBal < 0 ? 'neg' : '';
  app.innerHTML = `
    ${listHeader(v.list.name, true)}
    <main class="content list-content">
      <section class="summary card">
        <div class="summary-main">
          <div>
            <p class="eyebrow">${myBal > 0 ? 'Te deben' : myBal < 0 ? 'Debes' : 'Tu saldo'}</p>
            <p class="big ${balClass}">${myBal ? money(Math.abs(myBal) / 100) : 'Al día'}</p>
          </div>
          <div class="summary-side">
            <p class="muted">Total gastado</p>
            <p><strong>${money(total / 100)}</strong></p>
          </div>
        </div>
      </section>

      ${S.store.mode === 'cloud' ? membersRow(v.members) : ''}

      ${v.members.length < 2 && S.store.mode === 'cloud' ? `
        <section class="card hint-card">
          <p>Invita a las personas del grupo para poder dividir los gastos entre todos.</p>
          <button class="link" data-act="share">Invitar</button>
        </section>` : ''}

      ${plan.length ? `
        <section class="group">
          <h3 class="group-title">${icon.swap}<span>Para quedar a mano</span></h3>
          <ul class="items">${plan.map((p) => `
            <li class="item settle-row">
              <span class="settle-text">${settleText(p.from, p.to)}</span>
              <span class="item-price">${money(p.cents / 100)}</span>
              <button class="btn small" data-act="settle" data-from="${esc(p.from)}" data-to="${esc(p.to)}" data-cents="${p.cents}">Pagado</button>
            </li>`).join('')}
          </ul>
        </section>` : (v.expenses.length ? '<p class="all-done">Todos están a mano.</p>' : '')}

      ${people.length > 1 && v.expenses.length ? `
        <section class="group">
          <h3 class="group-title">${icon.wallet}<span>Saldos</span></h3>
          <ul class="items balances">${people.map((uid) => {
            const c = bal.get(uid) || 0;
            return `
              <li class="item">
                ${memberAvatar(uid, names.get(uid))}
                <span class="item-body static"><span class="item-name">${who(uid)}</span></span>
                <span class="item-price ${c > 0 ? 'pos' : c < 0 ? 'neg' : 'muted'}">${c > 0 ? `+${money(c / 100)}` : c < 0 ? `−${money(-c / 100)}` : 'al día'}</span>
              </li>`;
          }).join('')}</ul>
        </section>` : ''}

      ${paidRows.length && (v.members.length > 1 || paidRows.length > 1) ? `
        <section class="group">
          <h3 class="group-title">${icon.receipt}<span>Quién pagó${filtering ? ' (filtrado)' : ''}</span><span class="muted">${money(filteredSpent / 100)}</span></h3>
          <div class="card bars">
            ${paidRows.map(([uid, c]) => `
              <div class="bar-row">
                <span class="bar-name">${who(uid)}</span>
                <span class="bar-track"><span class="bar-fill ${uid === me ? 'mine' : ''}" style="width:${Math.max(2, (c / paidMax) * 100)}%"></span></span>
                <span class="bar-value">${money(c / 100)}<small>${pctOf(c, filteredSpent)}%</small></span>
              </div>`).join('')}
          </div>
        </section>` : ''}

      ${!v.expenses.length ? `
        <div class="empty">
          <p>Aún no hay gastos.</p>
          <p class="muted">Agrega cada gasto con quién lo pagó y entre quiénes se divide. La app calcula quién le debe a quién.</p>
        </div>` : ''}

      ${v.expenses.length >= 4 || filtering ? `
        <h2 class="section-title">Gastos</h2>
        <label class="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
          <input type="search" data-search="expenses" placeholder="Buscar gasto o persona" value="${esc(S.q)}" autocomplete="off" enterkeyhint="search" aria-label="Buscar gasto">
        </label>
        ${filterPeople.length > 1 ? `
          <nav class="chips" aria-label="Filtrar por persona">
            <button class="chip ${S.person === 'all' ? 'on' : ''}" data-act="person" data-uid="all">Todos</button>
            ${filterPeople.map((o) => `<button class="chip ${S.person === o.uid ? 'on' : ''}" data-act="person" data-uid="${esc(o.uid)}">${esc(o.uid === me ? 'Yo' : o.name)}</button>`).join('')}
          </nav>` : ''}
        ${months.length > 1 ? `
          <nav class="chips" aria-label="Filtrar por mes">
            <button class="chip ${S.period === 'all' ? 'on' : ''}" data-act="period" data-period="all">Todo</button>
            ${months.map((m) => `<button class="chip ${S.period === m ? 'on' : ''}" data-act="period" data-period="${m}">${esc(monthLabel(m))}</button>`).join('')}
          </nav>` : ''}
        ${filtering ? `
          <p class="filter-summary">
            <span>${filtered.length} ${filtered.length === 1 ? 'movimiento' : 'movimientos'} · ${money(filteredSpent / 100)}${filteredMine ? ` · tu parte ${money(filteredMine / 100)}` : ''}</span>
            <button class="link" data-act="clear-search">Quitar filtros</button>
          </p>` : ''}
        ${!filtered.length ? '<div class="empty"><p>Ningún gasto coincide con el filtro.</p></div>' : ''}` : ''}

      ${[...byDate.entries()].map(([d, list]) => `
        <section class="group">
          <h3 class="group-title"><span class="date-label">${esc(expenseDateLabel(d))}</span></h3>
          <ul class="items">${list.map(expenseRow).join('')}</ul>
        </section>`).join('')}
    </main>
    <button class="fab" data-act="add">${icon.plus}<span>Agregar gasto</span></button>`;
}

// Opciones de personas para elegir en los formularios: miembros actuales, más quien
// figure en el gasto que se edita aunque ya haya salido.
function personOptions(v, extra = []) {
  const names = peopleNames(v);
  const ids = [...new Set([...v.members.map((m) => m.uid), ...extra])];
  return ids
    .map((uid) => ({ uid, name: uid === S.store.uid ? `${S.me} (tú)` : names.get(uid) || 'Alguien' }))
    .sort((a, b) => (a.uid === S.store.uid ? -1 : b.uid === S.store.uid ? 1 : byName(a.name, b.name)));
}

const namesFor = (v, uids) => {
  const names = peopleNames(v);
  return Object.fromEntries([...new Set(uids)].map((u) => [u, (u === S.store.uid ? S.me : names.get(u) || 'Alguien').slice(0, 40)]));
};

function expenseSheet(e) {
  const v = S.view;
  const isNew = !e;
  const opts = personOptions(v, e ? [e.paidBy, ...e.split] : []);
  let paidBy = e?.paidBy || S.store.uid;
  let split = new Set(e?.split || v.members.map((m) => m.uid));

  openSheet(`
    <form class="sheet-form" novalidate>
      <h2>${isNew ? 'Agregar gasto' : 'Editar gasto'}</h2>
      <label class="field">
        <span>Descripción</span>
        <input name="description" maxlength="120" autocomplete="off" placeholder="Ej: Supermercado, Nafta, Cena" enterkeyhint="next" value="${esc(e?.description)}">
      </label>
      <div class="row">
        <label class="field">
          <span>Monto</span>
          <input name="amount" inputmode="decimal" autocomplete="off" placeholder="$ 0" value="${e ? esc(nfIn.format(e.amount)) : ''}">
        </label>
        <label class="field">
          <span>Fecha</span>
          <input name="date" type="date" value="${esc(e?.date || today())}">
        </label>
      </div>
      <div class="field">
        <span>Pagó</span>
        <div class="chips tight" data-group="paid">${opts.map((o) => `<button type="button" class="chip" data-uid="${esc(o.uid)}">${esc(o.name)}</button>`).join('')}</div>
      </div>
      <div class="field">
        <span class="field-head">Dividir entre <button type="button" class="link" data-all>Todos</button></span>
        <div class="chips tight" data-group="split">${opts.map((o) => `<button type="button" class="chip" data-uid="${esc(o.uid)}">${esc(o.name)}</button>`).join('')}</div>
        <span class="muted small" data-each></span>
      </div>
      <p class="form-error" aria-live="polite"></p>
      <div class="actions">
        ${isNew ? '<button type="button" class="btn" data-close>Cancelar</button>' : '<button type="button" class="btn danger-ghost" data-delete>Eliminar</button>'}
        <button type="submit" class="btn primary">${isNew ? 'Agregar' : 'Guardar'}</button>
      </div>
    </form>`, (sheet) => {
    const form = $('form', sheet);
    const err = $('.form-error', sheet);
    const paidChips = sheet.querySelectorAll('[data-group="paid"] .chip');
    const splitChips = sheet.querySelectorAll('[data-group="split"] .chip');
    const each = $('[data-each]', sheet);

    const refresh = () => {
      paidChips.forEach((c) => {
        c.classList.toggle('on', c.dataset.uid === paidBy);
        c.setAttribute('aria-pressed', String(c.dataset.uid === paidBy));
      });
      splitChips.forEach((c) => {
        c.classList.toggle('on', split.has(c.dataset.uid));
        c.setAttribute('aria-pressed', String(split.has(c.dataset.uid)));
      });
      const amount = parseNum(form.amount.value);
      each.textContent = amount > 0 && split.size
        ? `${money(amount / split.size)} por persona${split.size > 1 ? ` (${split.size})` : ''}`
        : split.size ? '' : 'Elige al menos una persona';
    };
    paidChips.forEach((c) => c.addEventListener('click', () => { paidBy = c.dataset.uid; refresh(); }));
    splitChips.forEach((c) => c.addEventListener('click', () => {
      if (split.has(c.dataset.uid)) split.delete(c.dataset.uid); else split.add(c.dataset.uid);
      refresh();
    }));
    $('[data-all]', sheet).addEventListener('click', () => {
      const all = v.members.map((m) => m.uid);
      split = split.size === all.length && all.every((u) => split.has(u)) ? new Set() : new Set(all);
      refresh();
    });
    form.amount.addEventListener('input', refresh);
    refresh();
    if (isNew) setTimeout(() => form.description.focus(), 60);

    $('[data-delete]', sheet)?.addEventListener('click', () => {
      if (!confirm(`¿Eliminar “${e.description || 'Gasto'}”?`)) return;
      S.store.deleteExpense(v.id, e.id);
      closeSheet();
      toast('Gasto eliminado');
    });

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const description = form.description.value.trim().slice(0, 120);
      const amount = parseNum(form.amount.value);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(form.date.value) ? form.date.value : today();
      if (!(amount > 0) || amount >= 1e9) { err.textContent = 'Escribe un monto mayor que 0.'; form.amount.focus(); return; }
      if (!split.size) { err.textContent = 'Elige entre quiénes se divide.'; return; }
      const splitArr = [...split];
      const fields = {
        kind: 'expense',
        description: description || 'Gasto',
        amount: Math.round(amount * 100) / 100,
        paidBy,
        split: splitArr,
        names: namesFor(v, [paidBy, ...splitArr]),
        date,
      };
      if (isNew) {
        S.store.putExpense(v.id, newId(10), { ...fields, createdBy: S.me, createdAt: Date.now() });
        toast(`Se agregó “${fields.description}”`);
      } else {
        S.store.putExpense(v.id, e.id, fields);
      }
      closeSheet();
    });
  });
}

// Registrar un pago entre dos personas (para saldar deudas).
function settlementSheet(e, suggested = null) {
  const v = S.view;
  const isNew = !e;
  const opts = personOptions(v, e ? [e.paidBy, e.split[0]] : suggested ? [suggested.from, suggested.to] : []);
  let from = e?.paidBy || suggested?.from || S.store.uid;
  let to = e?.split[0] || suggested?.to || opts.find((o) => o.uid !== from)?.uid || '';
  const amount = e ? e.amount : suggested ? suggested.cents / 100 : null;

  openSheet(`
    <form class="sheet-form" novalidate>
      <h2>${isNew ? 'Registrar un pago' : 'Editar pago'}</h2>
      <p class="muted small">Anota cuando alguien le devuelve dinero a otro, para que se actualicen los saldos.</p>
      <div class="field">
        <span>Quién paga</span>
        <div class="chips tight" data-group="from">${opts.map((o) => `<button type="button" class="chip" data-uid="${esc(o.uid)}">${esc(o.name)}</button>`).join('')}</div>
      </div>
      <div class="field">
        <span>A quién</span>
        <div class="chips tight" data-group="to">${opts.map((o) => `<button type="button" class="chip" data-uid="${esc(o.uid)}">${esc(o.name)}</button>`).join('')}</div>
      </div>
      <div class="row">
        <label class="field">
          <span>Monto</span>
          <input name="amount" inputmode="decimal" autocomplete="off" placeholder="$ 0" value="${amount != null ? esc(nfIn.format(amount)) : ''}">
        </label>
        <label class="field">
          <span>Fecha</span>
          <input name="date" type="date" value="${esc(e?.date || today())}">
        </label>
      </div>
      <p class="form-error" aria-live="polite"></p>
      <div class="actions">
        ${isNew ? '<button type="button" class="btn" data-close>Cancelar</button>' : '<button type="button" class="btn danger-ghost" data-delete>Eliminar</button>'}
        <button type="submit" class="btn primary">${isNew ? 'Registrar' : 'Guardar'}</button>
      </div>
    </form>`, (sheet) => {
    const form = $('form', sheet);
    const err = $('.form-error', sheet);
    const fromChips = sheet.querySelectorAll('[data-group="from"] .chip');
    const toChips = sheet.querySelectorAll('[data-group="to"] .chip');
    const refresh = () => {
      fromChips.forEach((c) => c.classList.toggle('on', c.dataset.uid === from));
      toChips.forEach((c) => c.classList.toggle('on', c.dataset.uid === to));
    };
    fromChips.forEach((c) => c.addEventListener('click', () => { from = c.dataset.uid; if (to === from) to = ''; refresh(); }));
    toChips.forEach((c) => c.addEventListener('click', () => { to = c.dataset.uid; if (to === from) from = ''; refresh(); }));
    refresh();

    $('[data-delete]', sheet)?.addEventListener('click', () => {
      if (!confirm('¿Eliminar este pago? Los saldos volverán a como estaban antes.')) return;
      S.store.deleteExpense(v.id, e.id);
      closeSheet();
      toast('Pago eliminado');
    });

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const amt = parseNum(form.amount.value);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(form.date.value) ? form.date.value : today();
      if (!from || !to || from === to) { err.textContent = 'Elige quién paga y a quién (dos personas distintas).'; return; }
      if (!(amt > 0) || amt >= 1e9) { err.textContent = 'Escribe un monto mayor que 0.'; form.amount.focus(); return; }
      const fields = {
        kind: 'settlement',
        description: '',
        amount: Math.round(amt * 100) / 100,
        paidBy: from,
        split: [to],
        names: namesFor(v, [from, to]),
        date,
      };
      if (isNew) {
        S.store.putExpense(v.id, newId(10), { ...fields, createdBy: S.me, createdAt: Date.now() });
        toast('Pago registrado');
      } else {
        S.store.putExpense(v.id, e.id, fields);
      }
      closeSheet();
    });
  });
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
  document.body.classList.add('sheet-open');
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
  document.body.classList.remove('sheet-open');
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
        <span class="product-input">
          <span class="item-emoji" data-emoji aria-hidden="true">${productEmoji(item?.name)}</span>
          <input name="producto" required maxlength="120" autocomplete="off" placeholder="Ej: Leche" enterkeyhint="next" value="${esc(item?.name)}">
        </span>
      </label>
      <p class="dup-hint" data-dup aria-live="polite"></p>
      <div class="row">
        <label class="field">
          <span>Cantidad</span>
          <input name="qty" inputmode="decimal" autocomplete="off" value="${esc(item ? nfIn.format(item.qty ?? 1) : '1')}">
        </label>
        <label class="field">
          <span>Precio por unidad</span>
          <input name="price" inputmode="decimal" autocomplete="off" placeholder="$ 0" value="${item?.price != null ? esc(nfIn.format(item.price)) : ''}">
        </label>
      </div>
      <label class="field">
        <span>Lugar</span>
        <input name="donde" maxlength="60" list="places-dl" autocomplete="off" placeholder="Ej: Supermercado, Feria" value="${esc(lastPlace)}">
      </label>
      ${places.length ? `<div class="chips tight">${places.map((p) => `<button type="button" class="chip" data-place="${esc(p)}">${placeLabel(p)}</button>`).join('')}</div>` : ''}
      <div class="field others-field">
        <span>Otros lugares y precios</span>
        <div class="others" data-others></div>
        <button type="button" class="link add-other" data-add-other>+ Agregar otro lugar</button>
      </div>
      <datalist id="places-dl">${places.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
      <p class="form-error" aria-live="polite"></p>
      <div class="actions">
        ${isNew ? '<button type="button" class="btn" data-done>Listo</button>' : '<button type="button" class="btn danger-ghost" data-delete>Eliminar</button>'}
        <button type="submit" class="btn primary">${isNew ? 'Agregar' : 'Guardar'}</button>
      </div>
    </form>`, (sheet) => {
    const form = $('form', sheet);
    const err = $('.form-error', sheet);
    sheet.querySelectorAll('.chip[data-place]').forEach((c) => c.addEventListener('click', () => {
      form.donde.value = c.dataset.place;
    }));
    if (isNew) setTimeout(() => form.producto.focus(), 60);

    // Ícono automático y aviso si el producto ya está pendiente en la lista.
    const emojiEl = $('[data-emoji]', sheet);
    const dupEl = $('[data-dup]', sheet);
    const sameAs = (name) => {
      const k = productKey(name);
      return k ? S.view.items.filter((x) => !x.bought && x.id !== item?.id && productKey(x.name) === k) : [];
    };
    const refreshName = () => {
      const name = form.producto.value;
      emojiEl.textContent = productEmoji(name);
      const same = sameAs(name);
      dupEl.textContent = same.length
        ? `Ya está en la lista: ${same.map((x) => `${x.name}${x.qty && x.qty !== 1 ? ` (${qtyText(x.qty)})` : ''}${x.place ? ` · ${x.place}` : ''}`).join(', ')}`
        : '';
    };
    form.producto.addEventListener('input', refreshName);
    refreshName();

    // "Listo": si quedó un producto escrito, se agrega antes de cerrar.
    let closeAfter = false;
    $('[data-done]', sheet)?.addEventListener('click', () => {
      if (!form.producto.value.trim()) return closeSheet();
      closeAfter = true;
      form.requestSubmit();
      closeAfter = false;
    });

    // Otros lugares y precios: filas lugar + precio; "Usar" la pasa a principal.
    const othersEl = $('[data-others]', sheet);
    const addOther = (o = {}, focus = false) => {
      if (othersEl.children.length >= MAX_OTHERS) return;
      const row = document.createElement('div');
      row.className = 'other-row';
      row.innerHTML = `
        <input data-oplace maxlength="60" list="places-dl" autocomplete="off" placeholder="Lugar" aria-label="Otro lugar" value="${esc(o.place || '')}">
        <input data-oprice inputmode="decimal" autocomplete="off" placeholder="$ 0" aria-label="Precio en ese lugar" value="${o.price != null ? esc(nfIn.format(o.price)) : ''}">
        <button type="button" class="btn small" data-use title="Comprar aquí">Usar</button>
        <button type="button" class="icon-btn small" data-remove aria-label="Quitar este lugar">×</button>`;
      $('[data-remove]', row).addEventListener('click', () => { row.remove(); syncAdd(); });
      $('[data-use]', row).addEventListener('click', () => {
        const [p, pr] = [$('[data-oplace]', row).value, $('[data-oprice]', row).value];
        $('[data-oplace]', row).value = form.donde.value;
        $('[data-oprice]', row).value = form.price.value;
        form.donde.value = p;
        form.price.value = pr;
        if (!$('[data-oplace]', row).value.trim() && !$('[data-oprice]', row).value.trim()) row.remove();
        syncAdd();
        toast(p ? `Comprar en ${p}` : 'Cambiado');
      });
      othersEl.append(row);
      syncAdd();
      if (focus) $('[data-oplace]', row).focus();
    };
    const syncAdd = () => { $('[data-add-other]', sheet).hidden = othersEl.children.length >= MAX_OTHERS; };
    (item?.others || []).forEach((o) => addOther(o));
    $('[data-add-other]', sheet).addEventListener('click', () => addOther({}, true));
    const readOthers = () => {
      const out = [];
      for (const row of othersEl.children) {
        const place = $('[data-oplace]', row).value.trim().slice(0, 60);
        const price = parseNum($('[data-oprice]', row).value);
        if (!place && price == null) continue;
        if (Number.isNaN(price) || (price != null && (price < 0 || price >= 1e8))) return { bad: $('[data-oprice]', row) };
        out.push({ place, price });
      }
      return { list: out };
    };

    $('[data-delete]', sheet)?.addEventListener('click', () => {
      S.store.deleteItem(v.id, item.id);
      closeSheet();
      toast(`Se eliminó “${item.name}”`);
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = form.producto.value.trim();
      const qty = parseNum(form.qty.value) ?? 1;
      const price = parseNum(form.price.value);
      const place = form.donde.value.trim().slice(0, 60);
      if (!name) { err.textContent = 'Escribe el nombre del producto.'; form.producto.focus(); return; }
      if (!(qty > 0) || qty > 9999) { err.textContent = 'La cantidad tiene que ser un número mayor que 0.'; form.qty.focus(); return; }
      if (Number.isNaN(price) || (price != null && (price < 0 || price >= 1e8))) { err.textContent = 'El precio no es válido.'; form.price.focus(); return; }
      const others = readOthers();
      if (others.bad) { err.textContent = 'Uno de los otros precios no es válido.'; others.bad.focus(); return; }
      err.textContent = '';
      rememberPlace(place);
      others.list.forEach((o) => rememberPlace(o.place));
      ls.set('mi.lastPlace', place);

      if (isNew) {
        const wasThere = sameAs(name).length > 0;
        S.store.putItem(v.id, newId(10), {
          name: name.slice(0, 120), qty, price, place, others: others.list,
          bought: false, addedBy: S.me, boughtBy: '', createdAt: Date.now(),
        });
        toast(wasThere ? `Se agregó “${name}” (ya estaba en la lista)` : `Se agregó “${name}”`);
        if (closeAfter) { closeSheet(); return; }
        // Seguir agregando: se mantiene el lugar.
        form.producto.value = '';
        form.qty.value = '1';
        form.price.value = '';
        othersEl.replaceChildren();
        syncAdd();
        refreshName();
        form.producto.focus();
      } else {
        S.store.putItem(v.id, item.id, { name: name.slice(0, 120), qty, price, place, others: others.list });
        closeSheet();
      }
    });
  });
}

const inviteUrl = () => `${location.origin}${location.pathname}?l=${encodeURIComponent(S.view.id)}&k=${encodeURIComponent(S.view.list.inviteCode)}`;

function shareSheet() {
  const v = S.view;
  if (!v?.list?.inviteCode) { toast('Un momento, se está cargando…'); return; }
  const url = inviteUrl();
  const canShare = typeof navigator.share === 'function';
  openSheet(`
    <div class="sheet-form">
      <h2>Invitar a “${esc(v.list.name)}”</h2>
      <p class="muted">Quien abra este enlace se une a la lista y puede verla y editarla. En <em>Miembros</em> ves quién está${isOwner() ? ' y puedes quitar a alguien' : ''}.</p>
      <div class="share-box">
        <input readonly value="${esc(url)}" aria-label="Enlace de la lista">
      </div>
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
      <button data-m="rename">Cambiar nombre</button>
      ${isExpenses() ? '<button data-m="settle">Registrar un pago</button>' : ''}
      ${S.store.mode === 'cloud' ? `<button data-m="share">Invitar a alguien</button>
      <button data-m="members">Miembros (${v.members.length})</button>` : ''}
      ${boughtCount ? `<button data-m="clear">Quitar comprados (${boughtCount})</button>` : ''}
      ${isTasks() && v.tasks.some((x) => x.done) ? `<button data-m="clear-done">Quitar hechas (${v.tasks.filter((x) => x.done).length})</button>` : ''}
      <button data-m="me">Tu nombre y avatar</button>
      ${isOwner()
    ? `<button data-m="delete" class="danger">Eliminar ${noun()} para todos</button>`
    : `<button data-m="leave" class="danger">Salir de ${isExpenses() ? 'este grupo' : 'esta lista'}</button>`}
      <button data-close class="cancel">Cancelar</button>
    </div>`, (sheet) => {
    sheet.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.m;
      closeSheet(true);
      if (m === 'rename') renaprofileSheet();
      if (m === 'share') shareSheet();
      if (m === 'clear') clearBought();
      if (m === 'clear-done') clearDone();
      if (m === 'me') profileSheet();
      if (m === 'members') membersSheet();
      if (m === 'settle') settlementSheet(null);
      if (m === 'leave') leaveList();
      if (m === 'delete') deleteList();
    }));
  });
}

function membersSheet() {
  const v = S.view;
  const owner = isOwner();
  const ownerUid = v.list.owner;
  const members = v.members.slice().sort((a, b) => (
    (a.uid === ownerUid ? -1 : b.uid === ownerUid ? 1 : 0) || (a.joinedAt || 0) - (b.joinedAt || 0)
  ));
  openSheet(`
    <div class="sheet-form">
      <h2>Miembros de “${esc(v.list.name)}”</h2>
      <ul class="member-list">
        ${members.map((m) => `
          <li>
            ${memberAvatar(m.uid, m.name)}
            <span class="member-name">${esc(m.name)}${m.uid === S.store.uid ? ' <span class="muted">(tú)</span>' : ''}
              ${m.uid === ownerUid ? '<span class="badge">Creador</span>' : ''}</span>
            ${owner && m.uid !== S.store.uid ? `<button class="link danger" data-remove="${esc(m.uid)}" data-name="${esc(m.name)}">Quitar</button>` : ''}
          </li>`).join('')}
      </ul>
      ${owner ? '<p class="muted small">Al quitar a alguien se genera un enlace de invitación nuevo y el anterior deja de funcionar, para que no pueda volver a entrar.</p>' : ''}
      <div class="actions">
        ${owner ? '<button type="button" class="btn" data-reset>Cambiar enlace</button>' : ''}
        <button type="button" class="btn primary" data-invite>Invitar</button>
      </div>
    </div>`, (sheet) => {
    sheet.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => {
      const debt = isExpenses() ? balances(v.expenses).get(b.dataset.remove) || 0 : 0;
      const warn = debt ? ` Tiene un saldo pendiente de ${money(Math.abs(debt) / 100)}, que seguirá figurando en las cuentas.` : '';
      if (!confirm(`¿Quitar a ${b.dataset.name}? Ya no podrá ver ni editar ${isExpenses() ? 'el grupo' : 'la lista'}.${warn}`)) return;
      S.store.removeMember(v.id, b.dataset.remove);
      closeSheet(true);
      toast(`Se quitó a ${b.dataset.name}`);
    }));
    $('[data-reset]', sheet)?.addEventListener('click', () => {
      if (!confirm('¿Generar un enlace de invitación nuevo? El enlace anterior dejará de funcionar. Los miembros actuales no se ven afectados.')) return;
      S.store.resetInvite(v.id);
      closeSheet(true);
      toast('Enlace nuevo generado');
    });
    $('[data-invite]', sheet).addEventListener('click', () => { closeSheet(true); shareSheet(); });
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

function renaprofileSheet() {
  const v = S.view;
  textSheet({
    title: 'Nombre de la lista', label: 'Nombre', value: v.list.name, placeholder: 'Ej: Compras de la semana',
    max: 80, submit: 'Guardar',
    onSave: (name) => { S.store.renameList(v.id, name); upsertMyList(v.id, name); },
  });
}

function newListSheet(type = 'shopping') {
  const exp = type === 'expenses';
  const tasks = type === 'tasks';
  textSheet({
    title: exp ? 'Nuevo grupo de gastos' : tasks ? 'Nueva lista de tareas' : 'Nueva lista de compras',
    label: 'Nombre',
    value: '',
    placeholder: exp ? 'Ej: Viaje a la costa, Casa' : tasks ? 'Ej: Casa, Mudanza, Cumpleaños' : 'Ej: Compras de la semana',
    max: 80,
    submit: 'Crear',
    onSave: async (name) => {
      const id = newId(12);
      // Se abre enseguida mostrando "Creando…"; openList espera la confirmación del servidor.
      // Sin conexión, la lista queda guardada en el teléfono y se envía después.
      const p = Promise.resolve(S.store.createList(id, name, S.me, type, S.avatar)).catch(() => {});
      S.creating.set(id, p);
      p.finally(() => S.creating.delete(id));
      upsertMyList(id, name, type);
      go(`#/l/${id}`);
    },
  });
}

const parseInvite = (val) => {
  const l = String(val).match(/[?&]l=([A-Za-z0-9_-]{6,64})/);
  const k = String(val).match(/[?&]k=([A-Za-z0-9_-]{6,64})/);
  return l && k ? { id: l[1], code: k[1] } : null;
};

function joinSheet() {
  const canPaste = Boolean(navigator.clipboard?.readText);
  openSheet(`
    <form class="sheet-form">
      <h2>Unirme a una lista</h2>
      <label class="field">
        <span>Enlace de invitación</span>
        <span class="paste-row">
          <input name="v" required maxlength="400" autocomplete="off" placeholder="Pega el enlace que te enviaron" enterkeyhint="done">
          ${canPaste ? '<button type="button" class="btn small" data-paste>Pegar</button>' : ''}
        </span>
      </label>
      <p class="hint">También puedes pegar el mensaje completo que te mandaron.</p>
      <div class="actions">
        <button type="button" class="btn" data-close>Cancelar</button>
        <button type="submit" class="btn primary">Unirme</button>
      </div>
    </form>`, (sheet) => {
    const form = $('form', sheet);
    const join = (val) => {
      const inv = parseInvite(val);
      if (!inv) { toast('Ese enlace no parece válido'); return; }
      closeSheet(true);
      ls.set(`mi.invite.${inv.id}`, inv.code);
      go(`#/l/${inv.id}`);
    };
    if (!canPaste) setTimeout(() => form.v.focus(), 60);
    $('[data-paste]', sheet)?.addEventListener('click', async () => {
      try {
        const txt = (await navigator.clipboard.readText()).trim();
        if (!txt) { toast('No hay nada copiado'); return; }
        form.v.value = txt.slice(0, 400);
        if (parseInvite(txt)) join(txt);
        else toast('Lo copiado no es una invitación');
      } catch {
        toast('No se pudo pegar: mantén pulsado el campo y elige Pegar');
        form.v.focus();
      }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      join(form.v.value.trim());
    });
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

function forgetList(id) {
  S.lists = S.lists.filter((l) => l.id !== id);
  saveLists();
  const sums = ls.get('mi.summaries', {});
  delete sums[id];
  ls.set('mi.summaries', sums);
  ls.del(`mi.invite.${id}`);
}

function leaveList() {
  const v = S.view;
  const debt = isExpenses() ? balances(v.expenses).get(S.store.uid) || 0 : 0;
  const warn = debt ? ` Tienes un saldo pendiente de ${money(Math.abs(debt) / 100)}, que seguirá figurando en las cuentas del grupo.` : '';
  if (!confirm(`¿Salir de ${isExpenses() ? 'este grupo' : 'esta lista'}? Seguirá existiendo para los demás. Para volver vas a necesitar un enlace de invitación.${warn}`)) return;
  stopWatching();
  S.store.leave(v.id);
  forgetList(v.id);
  go('#/');
}

function deleteList() {
  const v = S.view;
  const isExp = isExpenses();
  const others = v.members.length - 1;
  const msg = others > 0
    ? `¿Eliminar “${v.list.name}” para todos? ${others === 1 ? 'La otra persona' : `Las otras ${others} personas`} también ${isExp ? 'lo' : 'la'} perderán. No se puede deshacer.`
    : `¿Eliminar “${v.list.name}”? No se puede deshacer.`;
  if (!confirm(msg)) return;
  stopWatching();
  S.store.deleteList(v.id, {
    items: v.items.map((i) => i.id),
    expenses: v.expenses.map((e) => e.id),
    tasks: v.tasks.map((x) => x.id),
    members: v.members.map((m) => m.uid),
  });
  forgetList(v.id);
  go('#/');
  toast(isExp ? 'Grupo eliminado' : 'Lista eliminada');
}

/* ------------------------------------------------------- nombre y avatar --- */

function profileSheet() {
  let chosen = S.avatar;
  openSheet(`
    <form class="sheet-form">
      <h2>Tu nombre y avatar</h2>
      <label class="field">
        <span>Nombre</span>
        <input name="v" required maxlength="40" autocomplete="given-name" value="${esc(S.me)}" placeholder="Tu nombre" enterkeyhint="done">
      </label>
      <div class="field"><span>Avatar</span>${avatarPicker(chosen)}</div>
      <div class="actions">
        <button type="button" class="btn" data-close>Cancelar</button>
        <button type="submit" class="btn primary">Guardar</button>
      </div>
    </form>`, (sheet) => {
    const form = $('form', sheet);
    mountAvatarPicker(sheet, (k) => { chosen = k; });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = form.v.value.trim().slice(0, 40);
      if (!name) return;
      closeSheet(true);
      setMe(name, chosen);
    });
  });
}

function setMe(name, avatar) {
  S.me = name;
  S.avatar = avatar;
  ls.set('mi.me', name);
  ls.set('mi.avatar', avatar);
  if (S.store.mode === 'cloud') S.lists.forEach((l) => S.store.setMyName(l.id, name, avatar));
  route();
}

/* ---------------------------------------------------------------- eventos --- */

app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const v = S.view;

  if (act === 'home') go('#/');
  if (act === 'new-list') newListSheet(el.dataset.type);
  if (act === 'join') joinSheet();
  if (act === 'profile') profileSheet();
  if (act === 'add') { if (isExpenses()) expenseSheet(null); else if (isTasks()) taskSheet(null); else itemSheet(null); }
  if (act === 'task-filter') { S.taskFilter = el.dataset.f; renderList(); }
  if (act === 'clear-done') clearDone();
  if (act === 'edit-task') {
    const x = v?.tasks.find((y) => y.id === el.dataset.id);
    if (x) taskSheet(x);
  }
  if (act === 'toggle-task') {
    const x = v?.tasks.find((y) => y.id === el.dataset.id);
    if (!x) return;
    const done = !x.done;
    navigator.vibrate?.(10);
    S.store.putTask(v.id, x.id, { done, doneBy: done ? S.me : '', doneAt: done ? Date.now() : 0 });
    if (done) toast(`¡Hecho! “${x.title}”`);
  }
  if (act === 'edit-expense') {
    const e = v?.expenses.find((x) => x.id === el.dataset.id);
    if (e) (e.kind === 'settlement' ? settlementSheet : expenseSheet)(e);
  }
  if (act === 'settle') {
    settlementSheet(null, { from: el.dataset.from, to: el.dataset.to, cents: Number(el.dataset.cents) });
  }
  if (act === 'share') shareSheet();
  if (act === 'menu') menuSheet();
  if (act === 'rename') renaprofileSheet();
  if (act === 'clear-bought') clearBought();
  if (act === 'forget') { forgetList(v.id); go('#/'); }
  if (act === 'members') membersSheet();
  if (act === 'hide-ios-hint') { ls.set('mi.hideIOSHint', true); showHome(); }
  if (act === 'filter') {
    S.filter = el.dataset.place === '__all' ? 'all' : el.dataset.place;
    renderList();
  }
  if (act === 'person') { S.person = el.dataset.uid; renderList(); }
  if (act === 'period') { S.period = el.dataset.period; renderList(); }
  if (act === 'dup-search') { S.q = el.dataset.q; S.filter = 'all'; renderList(); }
  if (act === 'clear-search') { S.q = ''; S.person = 'all'; S.period = 'all'; S.taskFilter = 'all'; renderList(); }
  if (act === 'home-type') {
    // Tocar el widget o el filtro activo lo desactiva.
    S.home.type = S.home.type === el.dataset.type && el.classList.contains('widget') ? 'all' : el.dataset.type;
    showHome();
  }
  if (act === 'home-clear') { S.home = { q: '', type: 'all' }; showHome(); }
  if (act === 'edit') {
    const item = v?.items.find((i) => i.id === el.dataset.id);
    if (item) itemSheet(item);
  }
  if (act === 'toggle') {
    const item = v?.items.find((i) => i.id === el.dataset.id);
    if (!item) return;
    const bought = !item.bought;
    navigator.vibrate?.(10);
    const here = herePlace();
    if (bought && here && (item.place || '') !== here && atPlace(item, here)) {
      // Comprado en uno de los otros lugares: pasa a ser el principal, con su precio.
      const others = (item.others || []).filter((o) => o.place !== here);
      if (item.place || item.price != null) others.unshift({ place: item.place || '', price: item.price ?? null });
      S.store.putItem(v.id, item.id, {
        bought, boughtBy: S.me, place: here, price: priceAt(item, here), others: others.slice(0, MAX_OTHERS),
      });
      toast(`Comprado en ${here}`);
    } else {
      S.store.putItem(v.id, item.id, { bought, boughtBy: bought ? S.me : '' });
    }
  }
  if (act === 'install' && S.installPrompt) {
    S.installPrompt.prompt();
    await S.installPrompt.userChoice.catch(() => {});
    S.installPrompt = null;
    showHome();
  }
});

// Buscadores: se filtra mientras se escribe.
app.addEventListener('input', (e) => {
  const key = e.target.dataset?.search;
  if (!key) return;
  if (key === 'home') { S.home.q = e.target.value; showHome(); } else { S.q = e.target.value; renderList(); }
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
window.addEventListener('online', () => {
  updateNet();
  if (S.view?.offlineJoin) openList(S.view.id, { force: true });
  else if (S.view && !S.view.list) renderList();
});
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
