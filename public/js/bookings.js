'use strict';
/* ==========================================================================
   Bookings: Upcoming · Ongoing · Past · Cancelled, with check-in/out, cancel, walk-in
   ========================================================================== */
const TABS = [['upcoming', 'Upcoming'], ['ongoing', 'Ongoing'], ['past', 'Past'], ['cancelled', 'Cancelled']];
const SORT = {
  upcoming: (a, b) => a.checkin.localeCompare(b.checkin),
  ongoing: (a, b) => a.checkout.localeCompare(b.checkout),
  past: (a, b) => b.checkout.localeCompare(a.checkout),
  cancelled: (a, b) => (b.cancelledAt || 0) - (a.cancelledAt || 0),
};

function bookingCard(b) {
  return `<article class="bk" data-action="open-booking" data-id="${b.id}" tabindex="0" role="button" aria-label="Booking ${esc(b.guest)}">
    <div class="bk-top"><div><b>${esc(b.guest)}</b><small>#${b.id} · ${esc(b.type)} · Room ${b.room}</small></div>${statusChip(b)}</div>
    <div class="bk-mid"><div>${ic('calendar', 16)} ${fmtDate(b.checkin)} → ${fmtDate(b.checkout)} <em>${b.nights}N</em></div><div>${ic('users', 16)} ${b.guests} guest${b.guests > 1 ? 's' : ''}</div></div>
    <div class="bk-bot"><span class="chip ${b.pay}">${b.pay === 'prepaid' ? 'Prepaid' : 'Pay at hotel'}</span><b>${inr(b.amount)}</b></div></article>`;
}
function bookingListHTML() {
  const d = od(); const q = UI.q.trim().toLowerCase();
  let list = d.bookings.filter(b => tabOf(b) === UI.bookTab);
  if (q) list = list.filter(b => (b.guest + ' ' + b.id + ' ' + b.phone + ' ' + b.room).toLowerCase().includes(q));
  list.sort(SORT[UI.bookTab]);
  if (!list.length) {
    const msg = { upcoming: ['calendar', 'No upcoming bookings', 'When guests book your rooms, they show up here.'], ongoing: ['bed', 'No guests in-house', 'Guests you have checked in will appear here.'], past: ['clock', 'No past stays yet', 'Completed stays will be listed here.'], cancelled: ['x', 'Nothing cancelled', 'Cancelled bookings will be listed here.'] }[UI.bookTab];
    return emptyState(msg[0], q ? 'No matches' : msg[1], q ? 'Try a different name, booking ID or room number.' : msg[2], !q && UI.bookTab === 'upcoming' ? '<button class="btn primary mt" data-action="new-booking">Add a walk-in booking</button>' : '');
  }
  return `<div class="blist">${list.map(bookingCard).join('')}</div>`;
}
VIEWS.bookings = () => {
  const d = od();
  const counts = {}; TABS.forEach(([k]) => counts[k] = d.bookings.filter(b => tabOf(b) === k).length);
  return shell(`<div class="page-head"><div><h1>Bookings</h1><p>Manage every stay in one place.</p></div><button class="btn primary" data-action="new-booking">${ic('plus', 18)} New booking</button></div>
    ${d.status !== 'verified' ? `<div class="banner info">${ic('clock', 20)}<div><b>Bookings open after verification</b>We’re still verifying your property.</div></div>` : ''}
    <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button class="tab ${UI.bookTab === k ? 'active' : ''}" role="tab" data-action="tab" data-tab="${k}">${l}<em>${counts[k]}</em></button>`).join('')}</div>
    <div class="search">${ic('search', 18)}<input type="search" data-input="bsearch" placeholder="Search guest, booking ID or room" value="${esc(UI.q)}" aria-label="Search bookings"></div>
    <div id="blist">${bookingListHTML()}</div>`, 'bookings');
};
INPUTS.bsearch = el => { UI.q = el.value; const t = $('#blist'); if (t) t.innerHTML = bookingListHTML(); };
ACTIONS.tab = el => { UI.bookTab = el.dataset.tab; render(); };

/* ---------- booking detail ---------- */
function policyText(b) {
  if (b.pay !== 'prepaid') return 'This is a pay-at-hotel booking, so there is nothing to refund to the guest.';
  const days = nightsBetween(todayISO(), b.checkin);
  return days >= 1 ? `Guest is refunded in full (${inr(b.amount)}) because check-in is more than 24 hours away.` : `Cancelling inside 24 hours of check-in: first night (${inr(b.rate)}) is retained, ${inr(b.amount - b.rate)} is refunded.`;
}
function refundFor(b) { if (b.pay !== 'prepaid') return 0; return nightsBetween(todayISO(), b.checkin) >= 1 ? b.amount : b.amount - b.rate; }

ACTIONS['open-booking'] = el => {
  const b = getBooking(el.dataset.id); if (!b) return;
  const act = { confirmed: `<button class="btn primary" data-action="checkin-open" data-id="${b.id}">Check in guest</button><button class="btn danger" data-action="cancel-open" data-id="${b.id}">Cancel booking</button>`,
    checked_in: `<button class="btn primary" data-action="checkout-open" data-id="${b.id}">Check out guest</button>`, completed: '', cancelled: '' }[b.status];
  openModal(`${modalHead('Booking #' + b.id)}
    <div class="row between" style="margin-bottom:6px"><b style="font-family:var(--serif);font-size:22px">${esc(b.guest)}</b>${statusChip(b)}</div>
    <dl class="kv">
      <dt>Phone</dt><dd><a href="tel:+91${b.phone}">+91 ${b.phone}</a></dd>
      <dt>Room</dt><dd>${esc(b.type)} · Room ${b.room}</dd>
      <dt>Stay</dt><dd>${fmtDateY(b.checkin)} → ${fmtDateY(b.checkout)} (${b.nights} night${b.nights > 1 ? 's' : ''})</dd>
      <dt>Guests</dt><dd>${b.guests}</dd>
      <dt>Rate</dt><dd>${inr(b.rate)} / night</dd>
      <dt>Total</dt><dd>${inr(b.amount)}</dd>
      <dt>Payment</dt><dd>${b.pay === 'prepaid' ? 'Prepaid (paid online)' : 'Pay at hotel'}</dd>
      <dt>Source</dt><dd>${esc(b.source)}</dd>
      <dt>Guest ID checked</dt><dd>${b.idVerified ? 'Yes' : 'Not yet'}</dd>
      ${b.pay === 'pay_at_hotel' ? `<dt>Platform fee</dt><dd>${inr(feeOf(b))} ${b.feeDone ? '(deducted)' : '(at check-in)'}</dd>` : ''}
      ${b.status === 'cancelled' ? `<dt>Reason</dt><dd>${esc(b.cancelReason || '—')}</dd><dt>Refund to guest</dt><dd>${inr(b.refund || 0)}</dd>` : ''}
    </dl>
    ${act ? `<div class="actions">${act}</div>` : ''}`);
};

/* ---------- check-in ---------- */
ACTIONS['checkin-open'] = el => {
  const b = getBooking(el.dataset.id), d = od(); const fee = b.pay === 'pay_at_hotel' && !b.feeDone ? feeOf(b) : 0; const short = fee > d.wallet.balance;
  openModal(`${modalHead('Check in ' + esc(b.guest))}
    ${b.checkin > todayISO() ? `<div class="banner warn">${ic('clock', 20)}<div>This booking is for ${fmtDateY(b.checkin)}. You are checking in early.</div></div>` : ''}
    ${fee ? `<div class="policy"><b>Platform fee: ${inr(fee)}</b><br>Deducted from your wallet now. Wallet balance: <b>${inr(d.wallet.balance)}</b>.${short ? ` <span style="color:var(--red)">Not enough balance — please recharge first.</span>` : ''}</div>` : ''}
    ${short ? `<div class="actions"><button class="btn primary" data-action="add-money">Recharge wallet</button></div>` : `
    <form data-form="checkin" data-id="${b.id}" novalidate>
      <label class="check"><input type="checkbox" name="idok"><span>I have checked the guest’s original government photo ID.</span></label>
      <small class="err" data-err="idok"></small>
      <div class="actions"><button class="btn ghost" type="button" data-action="close-modal">Cancel</button><button class="btn primary" type="submit">Confirm check-in</button></div>
    </form>`}`);
};
FORMS.checkin = f => {
  const b = getBooking(f.dataset.id), d = od();
  if (!f.idok.checked) return showErrors(f, { idok: 'Please verify the guest ID to continue.' });
  const fee = b.pay === 'pay_at_hotel' && !b.feeDone ? feeOf(b) : 0;
  if (fee > d.wallet.balance) return toast('Insufficient wallet balance', 'error');
  if (fee) { debit(d, fee, `Platform fee · ${b.guest} (#${b.id})`, b.id); b.feeDone = true; }
  b.status = 'checked_in'; b.idVerified = true; b.checkedInAt = Date.now(); UI.bookTab = 'ongoing';
  note(d, 'Guest checked in', `${b.guest} checked in to Room ${b.room}.`); save(); closeModal(); toast(`${b.guest} checked in`); render();
};

/* ---------- check-out ---------- */
ACTIONS['checkout-open'] = el => {
  const b = getBooking(el.dataset.id);
  openModal(`${modalHead('Check out ' + esc(b.guest))}
    <dl class="kv"><dt>Room</dt><dd>${b.room} · ${esc(b.type)}</dd><dt>Stay</dt><dd>${fmtDate(b.checkin)} → ${fmtDate(b.checkout)}</dd><dt>Total bill</dt><dd>${inr(b.amount)}</dd></dl>
    <form data-form="checkout" data-id="${b.id}" novalidate>
      ${b.pay === 'pay_at_hotel' ? `<label class="check"><input type="checkbox" name="paid"><span>I have collected ${inr(b.amount)} from the guest.</span></label><small class="err" data-err="paid"></small>` : `<div class="policy">This booking was prepaid. ${inr(b.amount - feeOf(b))} will be settled to your bank account within 24 hours.</div>`}
      <div class="actions"><button class="btn ghost" type="button" data-action="close-modal">Cancel</button><button class="btn primary" type="submit">Confirm check-out</button></div>
    </form>`);
};
FORMS.checkout = f => {
  const b = getBooking(f.dataset.id), d = od();
  if (b.pay === 'pay_at_hotel' && !f.paid.checked) return showErrors(f, { paid: 'Please confirm that payment was collected.' });
  b.status = 'completed'; b.completedAt = Date.now(); UI.bookTab = 'past';
  note(d, 'Guest checked out', `${b.guest} checked out of Room ${b.room}.`); save(); closeModal(); toast(`${b.guest} checked out`); render();
};

/* ---------- cancel ---------- */
ACTIONS['cancel-open'] = el => {
  const b = getBooking(el.dataset.id);
  openModal(`${modalHead('Cancel booking')}
    <p style="margin-bottom:12px">Cancel <b>${esc(b.guest)}</b>’s booking (#${b.id}) for ${fmtDate(b.checkin)} – ${fmtDate(b.checkout)}?</p>
    <div class="policy">${policyText(b)}</div>
    <form data-form="cancel" data-id="${b.id}" novalidate>
      ${selectF('Reason', 'reason', '', ['Guest requested cancellation', 'Room not available / maintenance', 'Overbooking', 'Guest did not arrive', 'Other'])}
      <div class="actions"><button class="btn ghost" type="button" data-action="close-modal">Keep booking</button><button class="btn danger" type="submit">Cancel booking</button></div>
    </form>`);
};
FORMS.cancel = f => {
  const b = getBooking(f.dataset.id), d = od(); const reason = val(new FormData(f), 'reason');
  if (!reason) return showErrors(f, { reason: 'Select a reason.' });
  b.refund = refundFor(b); b.status = 'cancelled'; b.cancelledAt = Date.now(); b.cancelReason = reason; UI.bookTab = 'cancelled';
  note(d, 'Booking cancelled', `${b.guest}'s booking #${b.id} was cancelled.`); save(); closeModal(); toast('Booking cancelled'); render();
};

/* ---------- walk-in / manual booking ---------- */
ACTIONS['new-booking'] = () => {
  const d = od(); const types = d.property.types.filter(t => +t.count > 0);
  if (d.status !== 'verified') { return toast('You can add bookings once your property is verified', 'error'); }
  openModal(`${modalHead('New walk-in booking')}
    <form data-form="walkin" novalidate>
      <div class="grid2">${field('Guest name', 'guest', '')}${field('Guest mobile', 'phone', '', { mode: 'numeric', max: 10 })}</div>
      ${selectF('Room category', 'type', types[0] && types[0].name, types.map(t => [t.name, `${t.name} · ${inr(t.price)}/night`]), { noph: true })}
      <div class="grid3" style="grid-template-columns:1fr 1fr 1fr">${field('Check-in', 'checkin', todayISO(), { type: 'date', raw: `min="${todayISO()}"` })}${field('Nights', 'nights', 1, { type: 'number', raw: 'min="1" max="30"' })}${field('Guests', 'guests', 2, { type: 'number', raw: 'min="1" max="8"' })}</div>
      <div class="policy">Walk-in bookings are pay-at-hotel. A ${Math.round(CFG.platformFee * 100)}% platform fee is deducted from your wallet at check-in.</div>
      <div class="actions"><button class="btn ghost" type="button" data-action="close-modal">Cancel</button><button class="btn primary" type="submit">Create booking</button></div>
    </form>`);
};
const overlaps = (a1, a2, b1, b2) => a1 < b2 && b1 < a2;
FORMS.walkin = f => {
  const d = od(), fd = new FormData(f), e = {};
  const guest = val(fd, 'guest'), phone = val(fd, 'phone').replace(/\D/g, ''), type = val(fd, 'type'), checkin = val(fd, 'checkin'), n = parseInt(val(fd, 'nights'), 10), g = parseInt(val(fd, 'guests'), 10);
  if (guest.length < 2) e.guest = 'Enter the guest name.';
  if (!isPhone(phone)) e.phone = 'Enter a valid mobile number.';
  if (!checkin || checkin < todayISO()) e.checkin = 'Choose today or a future date.';
  if (!(n >= 1 && n <= 30)) e.nights = '1–30 nights.';
  if (!(g >= 1 && g <= 8)) e.guests = '1–8 guests.';
  if (!showErrors(f, e)) return;
  const ti = d.property.types.findIndex(t => t.name === type), t = d.property.types[ti], checkout = addDays(checkin, n);
  const busy = d.bookings.filter(b => b.type === type && (b.status === 'confirmed' || b.status === 'checked_in') && overlaps(checkin, checkout, b.checkin, b.checkout)).map(b => b.room);
  let room = null; for (let k = 1; k <= +t.count; k++) { const r = (ti + 1) * 100 + k; if (!busy.includes(r)) { room = r; break; } }
  if (!room) return showErrors(f, { type: `No ${type} rooms are free for those dates.` });
  const b = { id: 'SN' + Math.floor(30000 + Math.random() * 69999), guest, phone, type, room, checkin, checkout, nights: n, guests: g, rate: +t.price, amount: +t.price * n, pay: 'pay_at_hotel', source: 'Walk-in', status: 'confirmed', createdAt: Date.now(), idVerified: false, feeDone: false };
  d.bookings.push(b); UI.bookTab = 'upcoming'; note(d, 'Booking created', `${guest} · ${type} · Room ${room} · ${fmtDate(checkin)}.`); save(); closeModal(); toast(`Booking created · Room ${room}`);
  if (location.hash.indexOf('bookings') === -1) go('bookings'); else render();
};
