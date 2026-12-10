'use strict';
/* ==========================================================================
   Owner onboarding wizard: profile → ID (KYC) → property → documents/photos → bank → review
   ========================================================================== */
const STEPS = [
  { key: 'owner', title: 'Owner details', sub: 'Tell us about yourself. Details must match your government ID.' },
  { key: 'kyc', title: 'ID verification', sub: 'Upload a government ID and a selfie so we can verify you are the owner.' },
  { key: 'property', title: 'Property details', sub: 'Describe your property, rooms and rates exactly as guests will see them.' },
  { key: 'media', title: 'Documents & photos', sub: 'Proof of ownership and clear photos help us approve your listing faster.' },
  { key: 'bank', title: 'Bank & payouts', sub: 'Add the account where you want to receive your earnings.' },
  { key: 'review', title: 'Review & submit', sub: 'Check everything once. You can edit any section before submitting.' },
];
const eighteenAgo = () => { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return iso(d); };

/* ---------- step HTML ---------- */
const STEP_VIEWS = {
  owner: d => `
    ${uploadBox('Profile photo', 'profile', 'photo', { opt: true, text: 'Add a clear face photo' })}
    ${field('Full name (as on ID)', 'fullName', d.profile.fullName, { ac: 'name' })}
    <div class="grid2">
      ${field('Date of birth', 'dob', d.profile.dob, { type: 'date', raw: `max="${eighteenAgo()}"` })}
      ${selectF('Gender', 'gender', d.profile.gender, ['Male', 'Female', 'Other', 'Prefer not to say'])}
    </div>
    ${field('Residential address', 'address', d.profile.address, { ac: 'street-address', ph: 'House no, street, area' })}
    <div class="grid2">${field('City', 'city', d.profile.city)}${selectF('State', 'state', d.profile.state, STATES)}</div>
    ${field('Pincode', 'pincode', d.profile.pincode, { mode: 'numeric', max: 6 })}`,

  kyc: d => {
    const t = ID_TYPES[d.kyc.idType] || ID_TYPES.aadhaar;
    return `<div class="secure-note">${ic('lock', 18)}<span>Your documents are used only for verification. In this demo, files stay in your own browser.</span></div>
    ${selectF('Government ID type', 'idType', d.kyc.idType, Object.entries(ID_TYPES).map(([k, v]) => [k, v.label]), { noph: true, change: 'idType' })}
    ${field(`${t.label} number`, 'idNumber', d.kyc.idNumber || '', { hint: t.hint, raw: 'style="text-transform:uppercase"', mode: d.kyc.idType === 'aadhaar' ? 'numeric' : 'text' })}
    ${d.kyc.idType !== 'pan' ? field('PAN number', 'panNumber', d.kyc.panNumber || '', { hint: 'Required for payouts. Format: ABCDE1234F', max: 10, raw: 'style="text-transform:uppercase"' }) : ''}
    <div class="grid2">
      ${uploadBox(`${t.label} · front`, 'kyc', 'idFront', { text: 'Upload front side' })}
      ${t.back ? uploadBox(`${t.label} · back`, 'kyc', 'idBack', { text: 'Upload back side' }) : ''}
    </div>
    ${uploadBox('Selfie holding your ID', 'kyc', 'selfie', { text: 'Take or upload a selfie', capture: 'user' })}`;
  },

  property: d => {
    const p = d.property;
    return `${field('Property name', 'name', p.name || '', { ph: 'e.g. Sunrise Residency' })}
    <div class="grid2">${selectF('Property type', 'type', p.type, PROP_TYPES)}${field('Property contact number', 'phone', p.phone || '', { mode: 'numeric', max: 10 })}</div>
    ${textareaF('Description', 'description', p.description || '', { max: 500, hint: 'At least 30 characters. Mention location, nearby landmarks and what makes you special.' })}
    ${field('Full address', 'address', p.address || '')}
    ${field('Landmark', 'landmark', p.landmark || '', { opt: true })}
    <div class="grid3" style="grid-template-columns:1fr 1fr 1fr">${field('City', 'city', p.city || '')}${selectF('State', 'state', p.state, STATES)}${field('Pincode', 'pincode', p.pincode || '', { mode: 'numeric', max: 6 })}</div>
    <div class="grid2">${field('Check-in time', 'checkin', p.checkin, { type: 'time' })}${field('Check-out time', 'checkout', p.checkout, { type: 'time' })}</div>
    <h3 class="sub-h">Rooms &amp; rates</h3>
    <p class="hint" style="margin-bottom:10px">Enter the number of rooms and the price per night for each category you offer. Leave 0 if you don’t have that category.</p>
    ${p.types.map((t, i) => `<div class="room-row"><div class="rn">${t.name}</div>${field('Rooms', 'tc' + i, t.count, { type: 'number', raw: 'min="0" max="200"', mode: 'numeric' })}${field('Price / night (₹)', 'tp' + i, t.price, { type: 'number', raw: 'min="0" max="100000"', mode: 'numeric' })}</div><small class="err" data-err="types${i}" style="margin:-4px 0 8px"></small>`).join('')}
    <small class="err" data-err="types"></small>
    <h3 class="sub-h">Amenities</h3>
    <div class="check-grid">${AMENITIES.map(a => `<label><input type="checkbox" name="amenities" value="${a}" ${p.amenities.includes(a) ? 'checked' : ''}>${a}</label>`).join('')}</div>
    <small class="err" data-err="amenities"></small>
    <div style="margin-top:18px">${field('GSTIN', 'gst', p.gst || '', { opt: true, max: 15, hint: 'If your property is GST-registered.', raw: 'style="text-transform:uppercase"' })}</div>`;
  },

  media: d => `
    <h3 class="sub-h" style="margin-top:0">Property documents</h3>
    ${uploadBox('Proof of ownership / rent agreement', 'docs', 'ownership', { pdf: true, text: 'Upload ownership proof' })}
    ${uploadBox('Trade / Shop &amp; Establishment licence', 'docs', 'licence', { pdf: true, text: 'Upload licence' })}
    <div class="grid2">
      ${uploadBox('Police verification / local NOC', 'docs', 'police', { pdf: true, opt: true, text: 'Upload NOC' })}
      ${uploadBox('GST certificate', 'docs', 'gstCert', { pdf: true, opt: true, text: 'Upload GST certificate' })}
    </div>
    <h3 class="sub-h">Property photos <span class="muted" style="font-size:14px;font-family:var(--font);font-weight:500">(min 4, max 12)</span></h3>
    <p class="hint" style="margin-bottom:10px">Include the exterior, lobby, a room, and a bathroom. The first photo is your cover photo. Bright, landscape photos work best.</p>
    <div class="photo-grid">
      ${d.images.map((im, i) => `<div class="ph"><img src="${im.data}" alt="Property photo ${i + 1}">${i === 0 ? '<span class="cv">Cover</span>' : ''}<button type="button" data-action="rm-image" data-i="${i}" aria-label="Remove photo">${ic('x', 14)}</button></div>`).join('')}
      ${d.images.length < 12 ? `<label class="ph add"><span>${ic('camera', 24)}Add photos</span><input type="file" hidden multiple accept="image/*" data-upload-multi></label>` : ''}
    </div>
    <small class="err" data-err="images"></small>`,

  bank: d => `
    <div class="secure-note">${ic('lock', 18)}<span>Payouts are made only to a bank account in your name.</span></div>
    ${field('Account holder name', 'holder', d.bank.holder || d.profile.fullName || '', { hint: 'Should match the name on your ID.' })}
    ${selectF('Bank', 'bankName', d.bank.bankName, BANKS)}
    <div class="grid2">${field('Account number', 'account', d.bank.account || '', { mode: 'numeric', max: 18 })}${field('Confirm account number', 'account2', d.bank.account || '', { mode: 'numeric', max: 18 })}</div>
    <div class="grid2">${field('IFSC code', 'ifsc', d.bank.ifsc || '', { max: 11, raw: 'style="text-transform:uppercase"', hint: 'e.g. HDFC0001234' })}${field('UPI ID', 'upi', d.bank.upi || '', { opt: true, ph: 'name@bank' })}</div>
    ${uploadBox('Cancelled cheque / passbook page', 'bank', 'cheque', { pdf: true, opt: true, text: 'Upload cheque or passbook' })}`,

  review: d => {
    const t = ID_TYPES[d.kyc.idType]; const p = d.property;
    const rooms = p.types.filter(x => +x.count > 0);
    const blk = (n, title, body) => `<div class="sum-block"><div class="row between"><h4>${title}</h4><button type="button" class="link" data-action="step-jump" data-step="${n}">${ic('edit', 14)} Edit</button></div>${body}</div>`;
    return `${blk(0, 'Owner', `<div class="kv"><dt>Name</dt><dd>${esc(d.profile.fullName)}</dd><dt>Date of birth</dt><dd>${esc(fmtDateY(d.profile.dob))}</dd><dt>Address</dt><dd>${esc(d.profile.address)}, ${esc(d.profile.city)}, ${esc(d.profile.state)} ${esc(d.profile.pincode)}</dd></div>`)}
    ${blk(1, 'Identity', `<div class="kv"><dt>${t.label}</dt><dd>${mask(d.kyc.idNumber)}</dd><dt>PAN</dt><dd>${mask(d.kyc.idType === 'pan' ? d.kyc.idNumber : d.kyc.panNumber)}</dd><dt>Documents</dt><dd>${[d.kyc.idFront, d.kyc.idBack, d.kyc.selfie].filter(Boolean).length} uploaded</dd></div>`)}
    ${blk(2, 'Property', `<div class="kv"><dt>Name</dt><dd>${esc(p.name)}</dd><dt>Type</dt><dd>${esc(p.type)}</dd><dt>Location</dt><dd>${esc(p.city)}, ${esc(p.state)} ${esc(p.pincode)}</dd><dt>Rooms</dt><dd>${rooms.map(r => `${r.count} ${r.name} @ ${inr(r.price)}`).join('<br>')}</dd><dt>Amenities</dt><dd>${p.amenities.length} selected</dd></div>`)}
    ${blk(3, 'Documents &amp; photos', `<div class="kv"><dt>Documents</dt><dd>${Object.keys(d.docs).filter(k => d.docs[k]).length} uploaded</dd><dt>Photos</dt><dd>${d.images.length}</dd></div><div class="mini-thumbs">${d.images.slice(0, 6).map(i => `<img src="${i.data}" alt="">`).join('')}</div>`)}
    ${blk(4, 'Bank', `<div class="kv"><dt>Account holder</dt><dd>${esc(d.bank.holder)}</dd><dt>Bank</dt><dd>${esc(d.bank.bankName)}</dd><dt>Account</dt><dd>${mask(d.bank.account)}</dd><dt>IFSC</dt><dd>${esc(d.bank.ifsc)}</dd></div>`)}
    <label class="check"><input type="checkbox" name="c1" ${d.consent.c1 ? 'checked' : ''}><span>I declare that all details and documents are genuine and I am the owner or authorised representative of this property.</span></label>
    <small class="err" data-err="c1"></small>
    <label class="check"><input type="checkbox" name="c2" ${d.consent.c2 ? 'checked' : ''}><span>I agree to the Partner Terms, including the ${Math.round(CFG.platformFee * 100)}% platform fee on pay-at-hotel bookings.</span></label>
    <small class="err" data-err="c2"></small>`;
  },
};

/* ---------- read form values into owner data (no validation) ---------- */
const READ = {
  owner(fd, d) { Object.assign(d.profile, { fullName: val(fd, 'fullName'), dob: val(fd, 'dob'), gender: val(fd, 'gender'), address: val(fd, 'address'), city: val(fd, 'city'), state: val(fd, 'state'), pincode: val(fd, 'pincode') }); },
  kyc(fd, d) { d.kyc.idType = val(fd, 'idType') || d.kyc.idType; d.kyc.idNumber = val(fd, 'idNumber').toUpperCase().replace(/[\s-]/g, ''); if (fd.has('panNumber')) d.kyc.panNumber = val(fd, 'panNumber').toUpperCase().replace(/\s/g, ''); },
  property(fd, d) {
    const p = d.property;
    Object.assign(p, { name: val(fd, 'name'), type: val(fd, 'type'), phone: val(fd, 'phone').replace(/\D/g, ''), description: val(fd, 'description'), address: val(fd, 'address'), landmark: val(fd, 'landmark'), city: val(fd, 'city'), state: val(fd, 'state'), pincode: val(fd, 'pincode'), checkin: val(fd, 'checkin'), checkout: val(fd, 'checkout'), gst: val(fd, 'gst').toUpperCase() });
    p.amenities = fd.getAll('amenities');
    p.types.forEach((t, i) => { t.count = val(fd, 'tc' + i); t.price = val(fd, 'tp' + i); });
  },
  media() { },
  bank(fd, d) { Object.assign(d.bank, { holder: val(fd, 'holder'), bankName: val(fd, 'bankName'), account: val(fd, 'account').replace(/\D/g, ''), account2: val(fd, 'account2').replace(/\D/g, ''), ifsc: val(fd, 'ifsc').toUpperCase(), upi: val(fd, 'upi') }); },
  review(fd, d) { d.consent = { c1: !!fd.get('c1'), c2: !!fd.get('c2') }; },
};

/* ---------- validation ---------- */
const VALID = {
  owner(d) {
    const p = d.profile, e = {};
    if (!p.fullName || p.fullName.length < 3 || !/^[A-Za-z .'-]+$/.test(p.fullName)) e.fullName = 'Enter your full name as on your ID.';
    if (!p.dob) e.dob = 'Select your date of birth.'; else if (p.dob > eighteenAgo()) e.dob = 'You must be at least 18 years old.';
    if (!p.gender) e.gender = 'Select an option.';
    if (!p.address || p.address.length < 10) e.address = 'Enter your full residential address.';
    if (!p.city) e.city = 'Enter your city.';
    if (!p.state) e.state = 'Select your state.';
    if (!/^[1-9]\d{5}$/.test(p.pincode || '')) e.pincode = 'Enter a valid 6-digit pincode.';
    return e;
  },
  kyc(d) {
    const k = d.kyc, t = ID_TYPES[k.idType], e = {};
    if (!t) { e.idType = 'Select an ID type.'; return e; }
    if (!t.re.test(k.idNumber || '')) e.idNumber = `Enter a valid ${t.label} number. ${t.hint}.`;
    if (k.idType !== 'pan' && !ID_TYPES.pan.re.test(k.panNumber || '')) e.panNumber = 'Enter a valid PAN, e.g. ABCDE1234F.';
    if (!k.idFront) e['kyc.idFront'] = 'Upload the front of your ID.';
    if (t.back && !k.idBack) e['kyc.idBack'] = 'Upload the back of your ID.';
    if (!k.selfie) e['kyc.selfie'] = 'Upload a selfie holding your ID.';
    return e;
  },
  property(d) {
    const p = d.property, e = {};
    if (!p.name || p.name.length < 3) e.name = 'Enter your property name.';
    if (!p.type) e.type = 'Select a property type.';
    if (!isPhone(p.phone || '')) e.phone = 'Enter a valid 10-digit contact number.';
    if (!p.description || p.description.length < 30) e.description = 'Write at least 30 characters.';
    if (!p.address || p.address.length < 10) e.address = 'Enter the full property address.';
    if (!p.city) e.city = 'Enter the city.';
    if (!p.state) e.state = 'Select the state.';
    if (!/^[1-9]\d{5}$/.test(p.pincode || '')) e.pincode = 'Enter a valid pincode.';
    if (!p.checkin) e.checkin = 'Set check-in time.';
    if (!p.checkout) e.checkout = 'Set check-out time.';
    let any = false;
    p.types.forEach((t, i) => {
      const c = +t.count || 0, pr = +t.price || 0;
      if (c > 0) { any = true; if (pr < 300) e['types' + i] = `Enter a price of at least ₹300 for ${t.name} rooms.`; if (c > 200) e['types' + i] = 'Maximum 200 rooms per category.'; }
    });
    if (!any) e.types = 'Add at least one room category with a room count.';
    if (p.amenities.length < 3) e.amenities = 'Select at least 3 amenities.';
    if (p.gst && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(p.gst)) e.gst = 'Enter a valid 15-character GSTIN.';
    return e;
  },
  media(d) {
    const e = {};
    if (!d.docs.ownership) e['docs.ownership'] = 'Upload proof of ownership or a rent agreement.';
    if (!d.docs.licence) e['docs.licence'] = 'Upload your trade / establishment licence.';
    if (d.images.length < 4) e.images = `Add at least 4 photos (you have ${d.images.length}).`;
    return e;
  },
  bank(d) {
    const b = d.bank, e = {};
    if (!b.holder || b.holder.length < 3) e.holder = 'Enter the account holder name.';
    if (!b.bankName) e.bankName = 'Select your bank.';
    if (!/^\d{9,18}$/.test(b.account || '')) e.account = 'Enter a valid account number (9–18 digits).';
    if (b.account2 !== b.account) e.account2 = 'Account numbers do not match.';
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(b.ifsc || '')) e.ifsc = 'Enter a valid IFSC (e.g. HDFC0001234).';
    if (b.upi && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(b.upi)) e.upi = 'Enter a valid UPI ID, e.g. name@bank.';
    return e;
  },
  review(d) {
    const e = {};
    if (!d.consent.c1) e.c1 = 'Please confirm the declaration.';
    if (!d.consent.c2) e.c2 = 'Please accept the terms.';
    return e;
  },
};

/* ---------- view ---------- */
VIEWS.onboarding = () => {
  const d = od(), i = d.step || 0, S = STEPS[i], last = i === STEPS.length - 1;
  const steps = STEPS.map((s, n) => {
    const cls = n === i ? 'now' : (n <= (d.maxStep || 0) ? 'done' : '');
    const clickable = n <= (d.maxStep || 0) && n !== i;
    return `<${clickable ? 'button type="button" data-action="step-jump" data-step="' + n + '"' : 'div'} class="ob-step ${cls}"><span class="n">${cls === 'done' ? ic('check', 14) : n + 1}</span><span class="t">${s.title}</span></${clickable ? 'button' : 'div'}>`;
  }).join('');
  return `<div class="ob">
    <header class="ob-top">${brand()}<div class="ob-user"><span>${esc(me().name)}</span><button class="link" data-action="logout">Save &amp; exit</button></div></header>
    <div class="ob-wrap">
      <aside class="ob-steps" aria-label="Progress">${steps}</aside>
      <section class="ob-main">
        ${d.status === 'rejected' ? `<div class="banner err">${ic('x', 20)}<div><b>Verification needs your attention</b>${esc(d.rejectReason || 'Some details could not be verified.')} Please correct the details and submit again.</div></div>` : ''}
        <div class="ob-head"><small>Step ${i + 1} of ${STEPS.length}</small><h2>${S.title}</h2><p>${S.sub}</p></div>
        <form data-form="step" novalidate>
          ${STEP_VIEWS[S.key](d)}
          <div class="ob-actions">${i > 0 ? '<button type="button" class="btn ghost" data-action="step-back">Back</button>' : '<span></span>'}<button class="btn primary" type="submit">${last ? 'Submit for verification' : 'Save &amp; continue'}</button></div>
        </form>
      </section>
    </div></div>`;
};

function saveStepDraft() {
  const f = $('form[data-form="step"]'); if (!f) return; const d = od(); READ[STEPS[d.step || 0].key](new FormData(f), d);
}
FORMS.step = f => {
  const d = od(), key = STEPS[d.step || 0].key;
  READ[key](new FormData(f), d);
  const errs = VALID[key](d);
  if (!showErrors(f, errs)) { save(); return toast('Please fix the highlighted fields', 'error'); }
  if (key === 'review') {
    for (let n = 0; n < STEPS.length - 1; n++) { const e = VALID[STEPS[n].key](d); if (Object.keys(e).length) { d.step = n; save(); render(); return toast(`Please complete “${STEPS[n].title}” first`, 'error'); } }
    d.status = 'under_review'; d.submittedAt = Date.now(); d.rejectReason = '';
    note(d, 'Application submitted', 'We received your documents. Verification usually takes 24–48 hours.');
    save(); toast('Submitted for verification'); return go('home');
  }
  d.step++; d.maxStep = Math.max(d.maxStep || 0, d.step); save(); render(); window.scrollTo(0, 0);
};
ACTIONS['step-back'] = () => { saveStepDraft(); const d = od(); d.step = Math.max(0, d.step - 1); save(); render(); window.scrollTo(0, 0); };
ACTIONS['step-jump'] = el => { saveStepDraft(); const d = od(); d.step = +el.dataset.step; save(); render(); window.scrollTo(0, 0); };
CHANGES.idType = () => { saveStepDraft(); const d = od(); d.kyc.idFront = d.kyc.idFront; save(); render(); };

ACTIONS['rm-file'] = el => { saveStepDraft(); const [s, k] = el.dataset.path.split('.'); delete od()[s][k]; save(); render(); };
ACTIONS['rm-image'] = el => { saveStepDraft(); od().images.splice(+el.dataset.i, 1); save(); render(); };
