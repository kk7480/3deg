// App shell: sidebar, hash router, account/credits pill.
import { api } from './api.js';
import { $, $$, esc, fmtNum, toast } from './ui.js';

const ROUTES = [
  [/^#?\/?$/, () => import('./pages/prospect.js').then((m) => m.render), 'prospect'],
  [/^#\/search\/([\w-]+)$/, () => import('./pages/prospect.js').then((m) => m.render), 'prospect', ['id']],
  [/^#\/lists$/, () => import('./pages/lists.js').then((m) => m.renderIndex), 'lists'],
  [/^#\/lists\/([\w-]+)$/, () => import('./pages/lists.js').then((m) => m.renderList), 'lists', ['id']],
  [/^#\/sequences$/, () => import('./pages/sequences.js').then((m) => m.renderIndex), 'sequences'],
  [/^#\/sequences\/([\w-]+)$/, () => import('./pages/sequences.js').then((m) => m.renderSequence), 'sequences', ['id']],
  [/^#\/activity$/, () => import('./pages/activity.js').then((m) => m.render), 'activity'],
  [/^#\/import$/, () => import('./pages/importer.js').then((m) => m.render), 'import'],
  [/^#\/settings$/, () => import('./pages/settings.js').then((m) => m.render), 'settings'],
];

let lastHash = null;
async function route() {
  if (location.hash === lastHash) return;
  lastHash = location.hash;
  window.onbeforeunload = null;
  $('#drawer-root').innerHTML = '';
  const hash = location.hash || '#/';
  const match = ROUTES.map(([re, load, nav, keys = []]) => ({ m: hash.match(re), load, nav, keys })).find((r) => r.m);
  const view = $('#view');
  if (!match) { location.hash = '#/'; return; }
  $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === match.nav));
  const params = Object.fromEntries(match.keys.map((k, i) => [k, match.m[i + 1]]));
  try {
    const render = await match.load();
    await render(view, params);
  } catch (e) {
    view.innerHTML = `<div class="card"><h3>Something went wrong</h3><p class="muted">${esc(e.message)}</p></div>`;
  }
  view.focus({ preventScroll: true });
}

export async function refreshAccount() {
  const el = $('#credits');
  try {
    const a = await api('/api/account');
    $('#mock-badge').hidden = !a.mock;
    if (a.credits) {
      el.innerHTML = `<b>${fmtNum(a.credits.remaining)}</b> credits left`;
      el.title = `Hunter.io ${a.plan ?? ''} plan · ${fmtNum(a.credits.used)} of ${fmtNum(a.credits.available)} used${a.resetDate ? ` · resets ${a.resetDate}` : ''}`;
      el.classList.toggle('low', a.credits.remaining < 10);
    } else el.textContent = a.plan ?? 'Hunter connected';
  } catch (e) {
    el.textContent = 'Hunter unavailable';
    el.classList.add('low');
    el.title = e.message;
  }
}

export async function start() {
  window.addEventListener('hashchange', route);
  // Programmatic history.replaceState (e.g. a search getting its id) shouldn't re-render.
  const replace = history.replaceState.bind(history);
  history.replaceState = (s, t, url) => { replace(s, t, url); lastHash = location.hash; };
  route();
  refreshAccount();
  try {
    const h = await api('/api/health');
    $('#send-badge').hidden = !h.simulatedSending;
  } catch { toast('Server not reachable', 'bad'); }
}
