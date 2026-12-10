'use strict';
/* ==========================================================================
   Property: gallery, details, rooms & rates, amenities, availability toggle
   ========================================================================== */
function listingScore(d) {
  const p = d.property;
  const photos = Math.min(d.images.length, 8) / 8 * 35, am = Math.min(p.amenities.length, 10) / 10 * 25, ds = Math.min((p.description || '').length, 150) / 150 * 20, docs = (d.docs.ownership && d.docs.licence ? 20 : 0);
  return Math.round(photos + am + ds + docs);
}
VIEWS.property = () => {
  const d = od(), p = d.property, imgs = d.images; const gi = Math.min(UI.gal, Math.max(0, imgs.length - 1));
  const score = listingScore(d);
  const tips = []; if (imgs.length < 8) tips.push('Add more photos (8+ is ideal)'); if (p.amenities.length < 10) tips.push('List more amenities'); if ((p.description || '').length < 150) tips.push('Write a longer description');
  return shell(`<div class="page-head"><div><h1>${esc(p.name)}</h1><p>${ic('pin', 15)} ${esc(p.address)}, ${esc(p.city)}, ${esc(p.state)} ${esc(p.pincode)}</p></div><span class="chip ${d.status}">${d.status === 'verified' ? 'Verified' : 'Under verification'}</span></div>
    <div class="gallery">
      <div class="hero">${imgs.length ? `<img src="${imgs[gi].data}" alt="Property photo ${gi + 1}">` : emptyState('camera', 'No photos', '')}${gi === 0 && imgs.length ? '<span class="chip red cv" style="background:var(--red);color:#fff">Cover photo</span>' : ''}</div>
      <div class="thumbs">${imgs.map((im, i) => `<button class="thumb ${i === gi ? 'on' : ''}" data-action="gal" data-i="${i}" aria-label="Photo ${i + 1}"><img src="${im.data}" alt=""></button>`).join('')}
        ${imgs.length < 12 ? `<label class="thumb" style="display:grid;place-items:center;border:1.5px dashed var(--line-2);cursor:pointer;color:var(--ink-2)">${ic('plus', 22)}<input type="file" hidden multiple accept="image/*" data-upload-multi></label>` : ''}</div>
      ${imgs.length > 1 && gi > 0 ? `<div class="row" style="margin-top:8px"><button class="link" data-action="make-cover" data-i="${gi}">Make cover photo</button><button class="link danger" data-action="del-photo" data-i="${gi}">Delete photo</button></div>` : ''}
    </div>
    <div class="prop-grid">
      <div class="stack">
        <div class="card"><div class="row between"><h3>Rooms &amp; rates</h3><button class="btn soft sm" data-action="edit-rates">${ic('edit', 15)} Edit</button></div>
          <table class="rooms-tbl"><thead><tr><th>Category</th><th>Rooms</th><th>Price / night</th></tr></thead><tbody>${p.types.map(t => `<tr><td><b>${t.name}</b></td><td>${+t.count || 0}</td><td>${+t.count ? inr(t.price) : '—'}</td></tr>`).join('')}</tbody></table></div>
        <div class="card"><div class="row between"><h3>Amenities</h3><button class="btn soft sm" data-action="edit-amenities">${ic('edit', 15)} Edit</button></div><div class="tags" style="margin-top:10px">${p.amenities.map(a => `<span class="tag-pill">${esc(a)}</span>`).join('')}</div></div>
        <div class="card"><h3>About</h3><p style="color:var(--ink-2);margin-top:6px">${esc(p.description)}</p>
          <dl class="kv mt"><dt>Type</dt><dd>${esc(p.type)}</dd><dt>Check-in / out</dt><dd>${esc(p.checkin)} / ${esc(p.checkout)}</dd><dt>Contact</dt><dd>+91 ${esc(p.phone)}</dd>${p.gst ? `<dt>GSTIN</dt><dd>${esc(p.gst)}</dd>` : ''}${p.landmark ? `<dt>Landmark</dt><dd>${esc(p.landmark)}</dd>` : ''}</dl></div>
      </div>
      <div class="stack">
        <div class="card"><h3>Availability</h3>
          <div class="toggle-row"><div><b>Accept new bookings</b><small>Turn off to pause your listing</small></div><label class="switch"><input type="checkbox" data-change="accept" ${p.acceptBookings ? 'checked' : ''} aria-label="Accept new bookings"><i></i></label></div></div>
        <div class="card"><h3>Listing quality</h3><div class="row between"><small class="muted">Score</small><b>${score}/100</b></div><div class="meter"><i style="width:${score}%"></i></div>
          ${tips.length ? `<ul style="margin:8px 0 0 18px;color:var(--ink-2);font-size:14px">${tips.map(t => `<li>${t}</li>`).join('')}</ul>` : '<p class="muted">Great job! Your listing is complete.</p>'}</div>
        ${p.rating ? `<div class="card"><h3>Guest rating</h3><div class="row" style="margin-top:6px"><span style="color:var(--red)">${ic('star', 24)}</span><b style="font-family:var(--serif);font-size:30px">${p.rating}</b><span class="muted">${p.reviews || 0} reviews</span></div></div>` : ''}
      </div>
    </div>`, 'property');
};
ACTIONS.gal = el => { UI.gal = +el.dataset.i; render(); };
ACTIONS['make-cover'] = el => { const d = od(), i = +el.dataset.i; const [x] = d.images.splice(i, 1); d.images.unshift(x); UI.gal = 0; save(); toast('Cover photo updated'); render(); };
ACTIONS['del-photo'] = el => {
  const d = od(); if (d.images.length <= 4) return toast('Keep at least 4 photos on your listing', 'error');
  d.images.splice(+el.dataset.i, 1); UI.gal = 0; save(); toast('Photo deleted'); render();
};
CHANGES.accept = el => { const d = od(); d.property.acceptBookings = el.checked; save(); toast(el.checked ? 'Now accepting bookings' : 'Listing paused — no new bookings'); };

ACTIONS['edit-rates'] = () => {
  const p = od().property;
  openModal(`${modalHead('Edit rooms & rates')}<form data-form="rates" novalidate>
    ${p.types.map((t, i) => `<div class="room-row"><div class="rn">${t.name}</div>${field('Rooms', 'tc' + i, t.count, { type: 'number', raw: 'min="0" max="200"' })}${field('₹ / night', 'tp' + i, t.price, { type: 'number', raw: 'min="0" max="100000"' })}</div><small class="err" data-err="types${i}" style="margin:-4px 0 8px"></small>`).join('')}
    <small class="err" data-err="types"></small>
    <div class="actions"><button class="btn ghost" type="button" data-action="close-modal">Cancel</button><button class="btn primary" type="submit">Save changes</button></div></form>`);
};
FORMS.rates = f => {
  const d = od(), fd = new FormData(f), e = {}; let any = false;
  const next = d.property.types.map((t, i) => ({ name: t.name, count: val(fd, 'tc' + i), price: val(fd, 'tp' + i) }));
  next.forEach((t, i) => { const c = +t.count || 0, pr = +t.price || 0; if (c > 0) { any = true; if (pr < 300) e['types' + i] = `Enter at least ₹300 for ${t.name}.`; } });
  if (!any) e.types = 'Keep at least one room category.';
  if (!showErrors(f, e)) return;
  d.property.types = next; save(); closeModal(); toast('Rooms & rates updated'); render();
};
ACTIONS['edit-amenities'] = () => {
  const p = od().property;
  openModal(`${modalHead('Edit amenities')}<form data-form="amenities" novalidate><div class="check-grid">${AMENITIES.map(a => `<label><input type="checkbox" name="amenities" value="${a}" ${p.amenities.includes(a) ? 'checked' : ''}>${a}</label>`).join('')}</div><small class="err" data-err="amenities"></small>
    <div class="actions" style="margin-top:16px"><button class="btn ghost" type="button" data-action="close-modal">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`, { wide: true });
};
FORMS.amenities = f => {
  const list = new FormData(f).getAll('amenities');
  if (list.length < 3) return showErrors(f, { amenities: 'Select at least 3 amenities.' });
  od().property.amenities = list; save(); closeModal(); toast('Amenities updated'); render();
};
