'use strict';
/* Minimal admin console: review applications, inspect ID + documents, approve / reject. */
const root = document.getElementById('root');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tokenGet = () => { try { return sessionStorage.getItem('sn_admin') || ''; } catch (e) { return ''; } };
const tokenSet = t => { try { sessionStorage.setItem('sn_admin', t); } catch (e) { /* ignore */ } };
function toast(m, bad) { const t = document.createElement('div'); t.className = 'toast ' + (bad ? 'error' : ''); t.textContent = m; document.getElementById('toasts').appendChild(t); setTimeout(() => t.remove(), 3500); }
async function adm(method, url, body) {
  const r = await fetch(url, { method, headers: { Authorization: 'Bearer ' + tokenGet(), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || 'Request failed'); e.status = r.status; throw e; } return j;
}
function login(msg) {
  root.innerHTML = `<div class="card" style="max-width:420px;margin:12vh auto"><h3>Admin sign-in</h3><p class="sub">Enter the ADMIN_TOKEN configured on the server.</p>${msg ? `<div class="banner err">${esc(msg)}</div>` : ''}
    <label class="field"><span class="lbl">Admin token</span><input id="tok" type="password" autocomplete="off"></label><button class="btn primary block" id="go">Continue</button></div>`;
  document.getElementById('go').onclick = () => { tokenSet(document.getElementById('tok').value.trim()); list('under_review'); };
  document.getElementById('tok').onkeydown = e => { if (e.key === 'Enter') document.getElementById('go').click(); };
}
async function list(status) {
  let items;
  try { items = (await adm('GET', '/api/admin/applications?status=' + status)).items; } catch (e) { return login(e.status === 404 ? 'Admin is disabled: set ADMIN_TOKEN on the server.' : 'Invalid token.'); }
  const tabs = [['under_review', 'Awaiting review'], ['verified', 'Verified'], ['rejected', 'Rejected']];
  root.innerHTML = `<header><div><h1 style="font-size:28px">Applications</h1><p class="muted">Review owner KYC and property documents.</p></div><button class="btn ghost sm" id="out">Sign out</button></header>
    <div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === status ? 'active' : ''}" data-s="${k}">${l}</button>`).join('')}</div>
    <div class="list blist">${items.map(i => `<article class="bk" data-id="${i.id}"><div class="bk-top"><div><b>${esc(i.property || '(no property name)')}</b><small>${esc(i.name)} · ${esc(i.city)}</small></div><span class="chip ${i.status}">${esc(i.status.replace('_', ' '))}</span></div><div class="bk-mid"><div>${esc(i.phone)}</div><div>${esc(i.email)}</div></div><small class="muted">${i.submittedAt ? 'Submitted ' + new Date(i.submittedAt).toLocaleString('en-IN') : ''}</small></article>`).join('') || '<div class="empty"><b>Nothing here</b></div>'}</div>`;
  document.getElementById('out').onclick = () => { tokenSet(''); login(); };
  root.querySelectorAll('[data-s]').forEach(b => b.onclick = () => list(b.dataset.s));
  root.querySelectorAll('[data-id]').forEach(b => b.onclick = () => detail(b.dataset.id, status));
}
async function blobUrl(src) { const id = src.split('/').pop(); const r = await fetch('/api/admin/files/' + id, { headers: { Authorization: 'Bearer ' + tokenGet() } }); if (!r.ok) return null; return { url: URL.createObjectURL(await r.blob()), type: r.headers.get('content-type') }; }
async function detail(id, back) {
  const { user, status, data: d } = await adm('GET', '/api/admin/applications/' + id);
  const p = d.property || {}, k = d.kyc || {}, pr = d.profile || {}, b = d.bank || {};
  const files = [['ID front', k.idFront], ['ID back', k.idBack], ['Selfie with ID', k.selfie], ['Ownership proof', (d.docs || {}).ownership], ['Licence', (d.docs || {}).licence], ['Police / NOC', (d.docs || {}).police], ['GST certificate', (d.docs || {}).gstCert], ['Cheque / passbook', b.cheque], ...(d.images || []).map((im, i) => ['Photo ' + (i + 1), im])].filter(x => x[1] && x[1].fileId);
  root.innerHTML = `<header><button class="btn ghost sm" id="back">← Back</button><span class="chip ${status}">${esc(status.replace('_', ' '))}</span></header>
    <div class="cols"><div class="card"><h3>Owner</h3><dl class="kv"><dt>Name</dt><dd>${esc(pr.fullName)}</dd><dt>DOB</dt><dd>${esc(pr.dob)}</dd><dt>Phone</dt><dd>${esc(user.phone)}</dd><dt>Email</dt><dd>${esc(user.email)}</dd><dt>Address</dt><dd>${esc(pr.address)}, ${esc(pr.city)}, ${esc(pr.state)} ${esc(pr.pincode)}</dd><dt>ID type</dt><dd>${esc(k.idType)}</dd><dt>ID number</dt><dd>${esc(k.idNumber)}</dd><dt>PAN</dt><dd>${esc(k.panNumber || (k.idType === 'pan' ? k.idNumber : ''))}</dd></dl></div>
    <div class="card"><h3>Property</h3><dl class="kv"><dt>Name</dt><dd>${esc(p.name)}</dd><dt>Type</dt><dd>${esc(p.type)}</dd><dt>Address</dt><dd>${esc(p.address)}, ${esc(p.city)}, ${esc(p.state)} ${esc(p.pincode)}</dd><dt>GSTIN</dt><dd>${esc(p.gst || '—')}</dd><dt>Rooms</dt><dd>${(p.types || []).filter(t => +t.count).map(t => `${esc(t.count)} ${esc(t.name)} @ ₹${esc(t.price)}`).join('<br>')}</dd><dt>Bank</dt><dd>${esc(b.holder)} · ${esc(b.bankName)}<br>${esc(b.account)} · ${esc(b.ifsc)}</dd></dl></div></div>
    <div class="card mt"><h3>Documents &amp; photos</h3><div class="gal" id="gal">${files.map(() => '<span class="muted">Loading…</span>').join('')}</div></div>
    ${status === 'under_review' ? `<div class="card mt"><h3>Decision</h3><label class="field"><span class="lbl">Reason (required to reject)</span><textarea id="why" maxlength="300" placeholder="e.g. ID photo is blurry; name does not match ownership proof"></textarea></label><div class="row"><button class="btn primary" id="ok">Approve</button><button class="btn danger" id="no">Reject</button></div></div>` : ''}`;
  document.getElementById('back').onclick = () => list(back);
  const gal = document.getElementById('gal'); gal.innerHTML = '';
  for (const [label, f] of files) { const r = await blobUrl(f.data || '/api/files/' + f.fileId); const a = document.createElement('a'); if (r) { a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.innerHTML = r.type.startsWith('image/') ? `<img src="${r.url}" alt=""><span>${esc(label)}</span>` : `<span style="padding:34px 6px">📄 PDF</span><span>${esc(label)}</span>`; } else a.innerHTML = `<span>${esc(label)} (missing)</span>`; gal.appendChild(a); }
  const ok = document.getElementById('ok'), no = document.getElementById('no');
  if (ok) ok.onclick = async () => { try { await adm('POST', `/api/admin/applications/${id}/approve`); toast('Approved'); list('under_review'); } catch (e) { toast(e.message, true); } };
  if (no) no.onclick = async () => { const reason = document.getElementById('why').value.trim(); if (reason.length < 5) return toast('Please give a reason', true); try { await adm('POST', `/api/admin/applications/${id}/reject`, { reason }); toast('Rejected'); list('under_review'); } catch (e) { toast(e.message, true); } };
}
tokenGet() ? list('under_review') : login();
