'use strict';
/* ==========================================================================
   Router, global event delegation, bootstrap
   ========================================================================== */
const PUBLIC = ['login', 'signup', 'otp'];
const APP_ROUTES = ['home', 'bookings', 'wallet', 'property', 'profile', 'help'];
const TITLES = { login: 'Log in', signup: 'Register', otp: 'Verify mobile', onboarding: 'Set up your property', home: 'Home', bookings: 'Bookings', wallet: 'Wallet', property: 'Property', profile: 'Profile', help: 'Help & support' };

function render() {
  clearTimers();
  const name = location.hash.replace(/^#\/?/, '').split('/')[0] || '';
  if (db.session && !me()) db.session = null;
  if (!me()) {
    if (!PUBLIC.includes(name)) return go('login');
  } else {
    const d = od(); if (!d) { db.session = null; save(); return go('login'); }
    const setup = d.status === 'draft' || d.status === 'rejected';
    if (PUBLIC.includes(name) || !name) return go(setup ? 'onboarding' : 'home');
    if (setup && name !== 'onboarding') return go('onboarding');
    if (!setup && name === 'onboarding') return go('home');
    if (!APP_ROUTES.includes(name) && name !== 'onboarding') return go('home');
  }
  const view = VIEWS[name]; if (!view) return go('login');
  $('#app').innerHTML = view();
  document.title = `${TITLES[name] || 'StayNest'} · ${CFG.brand}`;
  if (AFTER[name]) AFTER[name]();
}

/* clicks */
document.addEventListener('click', e => {
  if (e.target.matches('[data-backdrop]')) return closeModal();
  const el = e.target.closest('[data-action]'); if (!el) return;
  const a = el.dataset.action;
  if (a === 'close-modal') return closeModal();
  if (ACTIONS[a]) ACTIONS[a](el, e);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#modal-root').firstChild) closeModal();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.bk[data-action]')) { e.preventDefault(); e.target.click(); }
});

/* form submits */
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault();
  const h = FORMS[f.dataset.form]; if (!h) return;
  Promise.resolve(h(f)).catch(err => { console.error(err); toast('Something went wrong. Please try again.', 'error'); });
});

/* live inputs */
document.addEventListener('input', e => { const t = e.target.closest('[data-input]'); if (t && INPUTS[t.dataset.input]) INPUTS[t.dataset.input](t); });

/* changes: file uploads + selects/toggles */
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.matches('[data-upload]')) {
    const file = t.files[0]; if (!file) return;
    const [s, k] = t.dataset.upload.split('.');
    try {
      saveStepDraft();
      const rec = await readFile(file, { pdf: (t.accept || '').includes('pdf') });
      const d = od(); const prev = d[s][k]; d[s][k] = rec;
      if (!save()) { if (prev) d[s][k] = prev; else delete d[s][k]; }
      render();
    } catch (err) { toast(err.message, 'error'); t.value = ''; }
  } else if (t.matches('[data-upload-multi]')) {
    const d = od(); const files = [...t.files].slice(0, 12 - d.images.length); if (!files.length) return;
    saveStepDraft(); let added = 0;
    for (const f of files) { try { const r = await readFile(f); d.images.push({ name: r.name, data: r.data, fileId: r.fileId }); added++; } catch (err) { toast(err.message, 'error'); } }
    if (added && !save()) d.images.splice(-added, added);
    render();
  } else if (t.matches('[data-change]')) {
    if (CHANGES[t.dataset.change]) CHANGES[t.dataset.change](t, e);
  }
});

let booted = false;
window.addEventListener('hashchange', () => { if (booted) { render(); window.scrollTo(0, 0); } });
async function boot() {
  $('#app').innerHTML = '<div style="min-height:100vh;display:grid;place-items:center"><div class="spinner"></div></div>';
  try { const c = await api('GET', '/api/config'); Object.assign(CFG, c); } catch (e) { /* defaults */ }
  try { const r = await api('GET', '/api/me'); if (adopt(r)) save(); }
  catch (e) { if (e.status && e.status !== 401) toast(e.message, 'error'); else if (!e.status) toast(e.message, 'error'); }
  booted = true; render();
}
boot();

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}
