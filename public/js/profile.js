'use strict';
/* ==========================================================================
   Profile, Help & support, Notifications
   ========================================================================== */
VIEWS.profile = () => {
  const d = od(), u = me(), p = d.profile, k = d.kyc, b = d.bank, t = ID_TYPES[k.idType] || ID_TYPES.aadhaar;
  const docs = [['ID · ' + t.label, 'Front', k.idFront], ['Selfie with ID', '', k.selfie], ['Ownership proof', '', d.docs.ownership], ['Trade / establishment licence', '', d.docs.licence], ['Police verification / NOC', '', d.docs.police], ['GST certificate', '', d.docs.gstCert]].filter(x => x[2]);
  const verified = d.status === 'verified';
  const tog = (key, title, sub) => `<div class="toggle-row"><div><b>${title}</b><small>${sub}</small></div><label class="switch"><input type="checkbox" data-change="setting" data-key="${key}" ${d.settings[key] ? 'checked' : ''} aria-label="${title}"><i></i></label></div>`;
  return shell(`<div class="card"><div class="profile-head"><div class="avatar">${avatarHTML(d, u)}</div><div style="flex:1;min-width:0"><h2 style="font-size:24px">${esc(p.fullName || u.name)}</h2><p class="muted">+91 ${esc(u.phone)} · ${esc(u.email)}</p><div style="margin-top:8px"><span class="chip ${d.status}">${ic(verified ? 'shield' : 'clock', 13)} ${ownerStatusLabel(d)}</span></div></div></div></div>
    <div class="cols mt">
      <div class="stack">
        <div class="card"><h3>Personal details</h3><dl class="kv mt"><dt>Date of birth</dt><dd>${p.dob ? fmtDateY(p.dob) : '—'}</dd><dt>Gender</dt><dd>${esc(p.gender || '—')}</dd><dt>Address</dt><dd>${esc(p.address || '—')}, ${esc(p.city || '')}, ${esc(p.state || '')} ${esc(p.pincode || '')}</dd><dt>${t.label}</dt><dd>${mask(k.idNumber)}</dd><dt>PAN</dt><dd>${mask(k.idType === 'pan' ? k.idNumber : k.panNumber)}</dd></dl></div>
        <div class="card"><h3>KYC &amp; documents</h3><p class="sub">${verified ? 'All documents are verified.' : 'Verification in progress.'}</p>
          ${docs.map(x => `<div class="doc-row"><span class="d-ic">${ic('file', 20)}</span><div><b>${x[0]}</b><small>${esc(x[2].name || 'Uploaded')}</small></div><span class="chip ${verified ? 'verified' : 'under_review'}">${verified ? 'Verified' : 'In review'}</span></div>`).join('') || '<p class="muted">No documents uploaded.</p>'}</div>
        <div class="card"><h3>Bank account</h3><dl class="kv mt"><dt>Holder</dt><dd>${esc(b.holder || '—')}</dd><dt>Bank</dt><dd>${esc(b.bankName || '—')}</dd><dt>Account</dt><dd>${mask(b.account)}</dd><dt>IFSC</dt><dd>${esc(b.ifsc || '—')}</dd><dt>UPI</dt><dd>${esc(b.upi || '—')}</dd></dl></div>
      </div>
      <div class="stack">
        <div class="card"><h3>Notifications</h3>${tog('push', 'Push notifications', 'New bookings and cancellations')}${tog('sms', 'SMS alerts', 'Wallet and payout updates')}${tog('email', 'Email summaries', 'Weekly performance report')}
          <div class="toggle-row"><div><b>Language</b><small>App language</small></div><select data-change="lang" aria-label="Language" style="padding:8px 10px;border-radius:10px;border:1.5px solid var(--line-2);background:#fff">${['English', 'हिन्दी', 'தமிழ்', 'తెలుగు', 'मराठी'].map(l => `<option ${d.settings.lang === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
        <div class="card"><h3>Account</h3><div class="stack mt">
          <a class="btn ghost block" href="#/help">${ic('help', 18)} Help &amp; support</a>
          <button class="btn ghost block" data-action="export-data">${ic('down', 18)} Download my data</button>
          ${u.demo ? `<button class="btn ghost block" data-action="reset-demo">Reset demo data</button>` : ''}
          <button class="btn ghost block" data-action="logout">${ic('logout', 18)} Log out</button>
          <button class="btn danger block" data-action="delete-account">Delete account &amp; data</button></div></div>
      </div>
    </div>`, 'profile');
};
CHANGES.setting = el => { od().settings[el.dataset.key] = el.checked; save(); toast('Preference saved'); };
CHANGES.lang = el => { od().settings.lang = el.value; save(); toast('Language preference saved (demo: UI stays in English)'); };

ACTIONS['export-data'] = () => {
  const d = JSON.parse(JSON.stringify(od())); const u = me();
  const strip = o => { if (o && typeof o === 'object') { for (const k in o) { if (k === 'data' && typeof o[k] === 'string' && o[k].startsWith('data:')) o[k] = '[image omitted]'; else strip(o[k]); } } };
  strip(d); d.account = { name: u.name, phone: u.phone, email: u.email };
  const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'staynest-my-data.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Your data has been downloaded');
};
ACTIONS['reset-demo'] = () => confirmBox({ title: 'Reset demo data?', body: 'This restores the sample bookings, wallet and property to their original state.', yes: 'Reset', action: 'reset-demo-yes' });
ACTIONS['reset-demo-yes'] = () => { const u = me(); db.data[u.id] = seedOwner(u); UI.bookTab = 'upcoming'; save(); closeModal(); toast('Demo data reset'); go('home'); };
ACTIONS['delete-account'] = () => confirmBox({ title: 'Delete your account?', body: 'Your profile, uploaded documents, property and booking history will be permanently deleted. This cannot be undone.', yes: 'Delete everything', danger: true, action: 'delete-yes' });
ACTIONS['delete-yes'] = async () => { try { await api('DELETE', '/api/account'); } catch (e) { return toast(e.message, 'error'); } resetSession(); closeModal(); toast('Account deleted'); go('login'); };

/* ---------- Help ---------- */
const FAQ = [
  ['How long does verification take?', 'Usually 24–48 hours after you submit your ID, property documents and photos. We will notify you as soon as your listing is live.'],
  ['Which documents are required?', 'A government photo ID (Aadhaar, PAN, Voter ID, Passport or Driving Licence), PAN for payouts, proof of ownership or a rent agreement, and a trade / establishment licence. Police verification and GST certificate are optional.'],
  ['How does the wallet work?', `Recharge your wallet by UPI, card or net banking. For pay-at-hotel bookings, a ${Math.round(CFG.platformFee * 100)}% platform fee is deducted from the wallet when you check the guest in. Prepaid bookings do not use the wallet.`],
  ['When do I get paid for prepaid bookings?', 'Prepaid earnings (after the platform fee) are settled to your bank account within 24 hours of guest check-out.'],
  ['What happens if I cancel a booking?', 'For prepaid bookings the guest is refunded in full if you cancel more than 24 hours before check-in; otherwise the first night is retained. Frequent host cancellations may affect your listing ranking.'],
  ['Can I pause my listing?', 'Yes. Open Property and switch off “Accept new bookings”. Existing bookings stay unaffected.'],
  ['How do I change my bank account?', 'Contact support with a cancelled cheque. For security, bank details can only be changed after a quick verification.'],
];
VIEWS.help = () => {
  const d = od();
  return shell(`<div class="page-head"><div><h1>Help &amp; support</h1><p>We’re here to help, every day of the week.</p></div></div>
    <div class="cols">
      <div class="stack">
        <div class="card"><h3>Contact us</h3><div class="stack mt"><a class="btn ghost block" href="tel:${CFG.supportPhone.replace(/-/g, '')}">${ic('phone', 18)} ${CFG.supportPhone}</a><a class="btn ghost block" href="mailto:${CFG.supportEmail}">${ic('mail', 18)} ${CFG.supportEmail}</a><p class="muted" style="font-size:13px">Support hours: 8 AM – 10 PM, all days (placeholder details for demo).</p></div></div>
        <div class="card"><h3>Raise a ticket</h3><form data-form="ticket" class="mt" novalidate>${selectF('Topic', 'topic', '', ['Bookings', 'Wallet & payments', 'Verification & documents', 'Payouts', 'Technical issue', 'Other'])}${textareaF('Message', 'msg', '', { max: 500, ph: 'Tell us what happened…' })}<button class="btn primary block" type="submit">Submit ticket</button></form></div>
        ${d.tickets.length ? `<div class="card"><h3>Your tickets</h3>${d.tickets.map(t => `<div class="doc-row"><span class="d-ic">${ic('help', 20)}</span><div><b>${esc(t.topic)}</b><small>#${t.id} · ${fmtTs(t.ts)}</small></div><span class="chip amber">Open</span></div>`).join('')}</div>` : ''}
      </div>
      <div class="card"><h3>Frequently asked questions</h3>${FAQ.map(([q, a]) => `<details class="faq"><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>
    </div>`, 'help');
};
FORMS.ticket = f => {
  const fd = new FormData(f), e = {}; if (!val(fd, 'topic')) e.topic = 'Choose a topic.'; if (val(fd, 'msg').length < 10) e.msg = 'Please describe the issue (at least 10 characters).';
  if (!showErrors(f, e)) return;
  const d = od(); d.tickets.unshift({ id: uid('TK'), topic: val(fd, 'topic'), msg: val(fd, 'msg'), ts: Date.now() }); save(); toast('Ticket submitted. We’ll reply within 24 hours.'); render();
};

/* ---------- Notifications ---------- */
ACTIONS['notify-open'] = () => {
  const d = od();
  openModal(`${modalHead('Notifications')}${d.notes.length ? d.notes.slice(0, 20).map(n => `<div class="note-item ${n.read ? '' : 'unread'}"><div><b>${esc(n.title)}</b><p style="color:var(--ink-2);font-size:14px">${esc(n.body)}</p><small>${fmtTs(n.ts)}</small></div></div>`).join('') : emptyState('bell', 'You’re all caught up', 'New alerts will show up here.')}
    ${d.notes.some(n => !n.read) ? '<div class="actions" style="margin-top:14px"><button class="btn ghost" data-action="mark-read">Mark all as read</button></div>' : ''}`);
};
ACTIONS['mark-read'] = () => { od().notes.forEach(n => n.read = true); save(); closeModal(); render(); };
