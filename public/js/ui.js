'use strict';
/* ==========================================================================
   UI primitives: toast, modal, form fields, upload boxes, app shell
   ========================================================================== */
function toast(msg, type = 'ok') {
  $$('#toasts .toast').forEach(x => { if (x.textContent === msg) x.remove(); });
  while ($('#toasts').children.length >= 2) $('#toasts').firstChild.remove();
  const t = document.createElement('div'); t.className = 'toast ' + type; t.setAttribute('role', 'status');
  t.innerHTML = `${ic(type === 'error' ? 'x' : 'check', 18)}<span>${esc(msg)}</span>`;
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), 3200); setTimeout(() => t.remove(), 3700);
}
function openModal(html, { wide = false } = {}) {
  $('#modal-root').innerHTML = `<div class="backdrop" data-backdrop><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  document.body.classList.add('noscroll');
  const first = $('#modal-root input:not([type=hidden]):not([type=checkbox]):not([type=radio]),#modal-root select');
  if (first && window.innerWidth > 700) first.focus();
}
function closeModal() { $('#modal-root').innerHTML = ''; document.body.classList.remove('noscroll'); }
const modalHead = t => `<div class="m-head"><h3>${t}</h3><button class="icon-btn" data-action="close-modal" aria-label="Close">${ic('x')}</button></div>`;
function confirmBox({ title, body, yes = 'Confirm', danger = false, action, data = '' }) {
  openModal(`${modalHead(title)}<p style="margin-bottom:18px;color:var(--ink-2)">${body}</p><div class="actions"><button class="btn ghost" data-action="close-modal">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-action="${action}" ${data}>${yes}</button></div>`);
}

/* ---------- form helpers ---------- */
function field(label, name, v = '', o = {}) {
  const a = [`name="${name}"`, `type="${o.type || 'text'}"`, `value="${esc(v)}"`];
  if (o.ph) a.push(`placeholder="${esc(o.ph)}"`);
  if (o.max) a.push(`maxlength="${o.max}"`);
  if (o.mode) a.push(`inputmode="${o.mode}"`);
  if (o.ac) a.push(`autocomplete="${o.ac}"`);
  if (o.raw) a.push(o.raw);
  const input = o.pw
    ? `<div class="pw-wrap"><input ${a.join(' ')}><button type="button" class="toggle" data-action="toggle-pw" tabindex="-1">Show</button></div>`
    : `<input ${a.join(' ')}>`;
  return `<label class="field"><span class="lbl">${label}${o.opt ? ' <em>optional</em>' : ''}</span>${input}<small class="err" data-err="${name}"></small>${o.hint ? `<small class="hint">${o.hint}</small>` : ''}</label>`;
}
function selectF(label, name, v, opts, o = {}) {
  const options = opts.map(x => { const [k, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
  return `<label class="field"><span class="lbl">${label}${o.opt ? ' <em>optional</em>' : ''}</span><select name="${name}" ${o.change ? `data-change="${o.change}"` : ''}>${o.noph ? '' : `<option value="">${o.ph || 'Select'}</option>`}${options}</select><small class="err" data-err="${name}"></small></label>`;
}
function textareaF(label, name, v = '', o = {}) {
  return `<label class="field"><span class="lbl">${label}${o.opt ? ' <em>optional</em>' : ''}</span><textarea name="${name}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.max ? `maxlength="${o.max}"` : ''}>${esc(v)}</textarea><small class="err" data-err="${name}"></small>${o.hint ? `<small class="hint">${o.hint}</small>` : ''}</label>`;
}
function showErrors(root, errs) {
  $$('.err', root).forEach(e => e.textContent = '');
  $$('.invalid', root).forEach(e => e.classList.remove('invalid'));
  let first = null;
  Object.keys(errs).forEach(k => {
    const el = root.querySelector(`[data-err="${k}"]`); if (!el) return;
    el.textContent = errs[k];
    const wrap = el.closest('.field,.upload') || el; wrap.classList.add('invalid'); if (!first) first = wrap;
  });
  if (first) {
    first.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const fi = first.querySelector('input:not([type=file]):not([type=hidden]),select,textarea'); if (fi) fi.focus({ preventScroll: true });
  }
  return Object.keys(errs).length === 0;
}

/* upload box: scope = section of owner data, key = field */
const getFile = (scope, key) => (od()[scope] || {})[key];
function uploadBox(label, scope, key, o = {}) {
  const f = getFile(scope, key); const path = `${scope}.${key}`;
  const accept = o.pdf ? 'image/*,application/pdf' : 'image/*';
  let inner;
  if (f) {
    inner = `${f.data ? `<img src="${f.data}" alt="${esc(label)}">` : `<div class="doc-ico">${ic('file', 34)}</div>`}
      <div class="up-name">${esc(f.name)}${f.size ? ` · ${(f.size / 1024).toFixed(0)} KB` : ''}</div>
      <div class="up-actions"><label class="link">Replace<input type="file" hidden data-upload="${path}" accept="${accept}"></label><button type="button" class="link danger" data-action="rm-file" data-path="${path}">Remove</button></div>`;
  } else {
    inner = `<label class="drop">${ic('upload', 22)}<span>${o.text || 'Tap to upload'}</span><small>JPG, PNG${o.pdf ? ' or PDF' : ''} · max 5 MB</small><input type="file" hidden data-upload="${path}" accept="${accept}" ${o.capture ? `capture="${o.capture}"` : ''}></label>`;
  }
  return `<div class="upload ${f ? 'has' : ''}"><div class="up-head"><b>${label}</b>${o.opt ? '<em>optional</em>' : ''}</div>${inner}<small class="err" data-err="${path}"></small></div>`;
}

/* ---------- status helpers ---------- */
const STATUS_LABEL = { confirmed: 'Upcoming', checked_in: 'Ongoing', completed: 'Completed', cancelled: 'Cancelled' };
const statusChip = b => `<span class="chip ${b.status}">${STATUS_LABEL[b.status]}</span>`;
const tabOf = b => ({ confirmed: 'upcoming', checked_in: 'ongoing', completed: 'past', cancelled: 'cancelled' }[b.status]);
const ownerStatusLabel = d => ({ draft: 'Setup in progress', under_review: 'Under verification', verified: 'Verified partner', rejected: 'Action needed' }[d.status]);
const avatarHTML = (d, u) => d.profile.photo && d.profile.photo.data ? `<img src="${d.profile.photo.data}" alt="">` : esc(initials(d.profile.fullName || u.name));

/* ---------- app shell (sidebar on desktop, bottom nav on mobile) ---------- */
function shell(inner, active) {
  const d = od(), u = me(); const unread = d.notes.filter(n => !n.read).length;
  const items = [['home', 'Home', 'home'], ['bookings', 'Bookings', 'calendar'], ['wallet', 'Wallet', 'wallet'], ['property', 'Property', 'building'], ['profile', 'Profile', 'user']];
  const nav = cls => items.map(([k, l, i]) => `<a href="#/${k}" class="${cls} ${active === k ? 'active' : ''}" ${active === k ? 'aria-current="page"' : ''}>${ic(i, 22)}<span>${l}</span></a>`).join('');
  return `<div class="shell">
    <aside class="side">${brand()}<nav>${nav('nav-item')}</nav>
      <div class="side-foot">
        ${u.demo ? '<div style="padding:0 6px 8px"><span class="pill-demo">Demo account</span></div>' : ''}
        <a href="#/help" class="nav-item ${active === 'help' ? 'active' : ''}">${ic('help', 22)}<span>Help &amp; support</span></a>
        <button class="nav-item" data-action="logout">${ic('logout', 22)}<span>Log out</span></button>
      </div></aside>
    <div class="main-col">
      <header class="topbar">
        <div class="tb-brand">${logoMark(30)}<b>StayNest</b></div>
        <div class="tb-title"><small>${ownerStatusLabel(d)}</small><b>${esc(d.property.name || 'Your property')}</b></div>
        <div class="tb-right">
          <button class="icon-btn" data-action="notify-open" aria-label="Notifications">${ic('bell')}${unread ? `<i class="dot">${unread}</i>` : ''}</button>
          <a class="avatar" href="#/profile" aria-label="Profile">${avatarHTML(d, u)}</a>
        </div>
      </header>
      <main class="content" id="content">${inner}</main>
    </div>
    <nav class="bottom" aria-label="Main">${nav('bn-item')}</nav>
  </div>`;
}
const emptyState = (icon, title, text, btn = '') => `<div class="empty"><div class="em-ic">${ic(icon, 30)}</div><b>${title}</b><p>${text}</p>${btn}</div>`;
