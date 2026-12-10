'use strict';
/* ==========================================================================
   Home: verification status (while under review) and the live dashboard
   ========================================================================== */
const totalRooms = d => d.property.types.reduce((s, t) => s + (+t.count || 0), 0);
const getBooking = id => od().bookings.find(b => b.id === id);

function stats(d) {
  const today = todayISO(), B = d.bookings;
  const arrivals = B.filter(b => b.status === 'confirmed' && b.checkin === today);
  const departures = B.filter(b => b.status === 'checked_in' && b.checkout <= today);
  const inHouse = B.filter(b => b.status === 'checked_in');
  const rooms = totalRooms(d) || 1;
  const since = addDays(today, -30);
  const earned = B.filter(b => (b.status === 'completed' || b.status === 'checked_in') && b.checkin >= since && b.checkin <= today);
  const gross = earned.reduce((s, b) => s + b.amount, 0);
  const net = earned.reduce((s, b) => s + b.amount - feeOf(b), 0);
  // last 7 days revenue by night
  const days = []; for (let i = 6; i >= 0; i--) {
    const day = addDays(today, -i);
    const rev = B.filter(b => (b.status === 'completed' || b.status === 'checked_in') && b.checkin <= day && day < b.checkout).reduce((s, b) => s + b.rate, 0);
    days.push({ day, rev, today: i === 0 });
  }
  return { arrivals, departures, inHouse, occupancy: Math.min(100, Math.round(inHouse.length / rooms * 100)), gross, net, days, rooms };
}

async function approveOwner() {
  const d = od(); if (!d || d.status !== 'under_review') return;
  try {
    await flush();
    const r = await api('POST', '/api/kyc/demo-approve');           // demo-only; real approvals come from the admin console
    const nd = r.data; db.data[db.session] = nd;
    if (CFG.demoSeed && !(nd.bookings || []).length) {
      nd.bookings = seedBookings(nd.property.types); nd.property.rating = 4.5; nd.property.reviews = 0;
      note(nd, 'Sample bookings added', 'Demo data so you can explore the app.');
    }
    save(); toast('Your property is verified and live!'); render();
  } catch (e) { toast(e.message, 'error'); }
}
ACTIONS['sim-approve'] = approveOwner;
ACTIONS['sim-reject'] = async () => {
  try { await flush(); const r = await api('POST', '/api/kyc/demo-reject'); db.data[db.session] = r.data; toast('Application sent back for corrections', 'error'); go('onboarding'); }
  catch (e) { toast(e.message, 'error'); }
};

function reviewCard(d) {
  const left = Math.max(0, Math.ceil((d.submittedAt + CFG.approvalSeconds * 1000 - Date.now()) / 1000));
  return `<div class="page-head"><div><h1>Application received</h1><p>Hi ${esc(d.profile.fullName.split(' ')[0])}, we’re verifying <b>${esc(d.property.name)}</b>.</p></div><span class="chip under_review">Under verification</span></div>
  <div class="card status-card">
    <ul class="timeline">
      <li class="done"><span class="n">${ic('check', 15)}</span><div><b>Account created</b><small>Mobile number verified with OTP</small></div></li>
      <li class="done"><span class="n">${ic('check', 15)}</span><div><b>Details &amp; documents submitted</b><small>${fmtTs(d.submittedAt)}</small></div></li>
      <li class="now"><span class="n">3</span><div><b>ID &amp; document verification</b><small>Our team is checking your ID, ownership proof and photos. Usually 24–48 hours.</small></div></li>
      <li><span class="n">4</span><div><b>Listing goes live</b><small>You start receiving bookings and can recharge your wallet.</small></div></li>
    </ul>
    ${CFG.autoApprove ? `<div class="banner info">${ic('clock', 20)}<div><b>Demo shortcut</b>Auto-approving in <b id="cd">${left}</b> seconds so you can see the full dashboard.</div></div>` : ''}
    ${CFG.autoApprove ? `<div class="demo-ctl"><small class="muted">Demo controls (switched off in production — approval is done by the StayNest team)</small>
      <div class="row mt" style="margin-top:10px"><button class="btn primary sm" data-action="sim-approve">Approve now</button><button class="btn danger sm" data-action="sim-reject">Simulate rejection</button></div></div>` : `<div class="banner info">${ic('clock', 20)}<div><b>We’ll notify you</b>This page updates automatically once the review is done.</div></div>`}
  </div>
  <div class="cols mt">
    <div class="card"><h3>While you wait</h3><p class="sub">Things that help you get your first booking faster.</p><div class="stack"><div class="row">${ic('camera', 20)}<span>Add more bright, high-quality photos</span></div><div class="row">${ic('wallet', 20)}<span>Keep a wallet balance ready for pay-at-hotel fees</span></div><div class="row">${ic('phone', 20)}<span>Keep your property phone reachable for guests</span></div></div></div>
    <div class="card"><h3>Your submission</h3><p class="sub">Need to change something?</p><div class="kv"><dt>Property</dt><dd>${esc(d.property.name)}</dd><dt>Photos</dt><dd>${d.images.length}</dd><dt>Rooms</dt><dd>${totalRooms(d)}</dd></div><a class="btn ghost sm" href="#/help">Contact support</a></div>
  </div>`;
}
AFTER.home = () => {
  const d = od(); if (!d || d.status !== 'under_review') return;
  if (CFG.autoApprove) {
    const el = $('#cd'); if (!el) return;
    const tm = setInterval(() => {
      const left = Math.ceil((d.submittedAt + CFG.approvalSeconds * 1000 - Date.now()) / 1000);
      if (left <= 0) { clearInterval(tm); approveOwner(); } else el.textContent = left;
    }, 500); timers.push(tm);
  } else {
    timers.push(setInterval(async () => {                      // wait for the admin team's decision
      try { const r = await api('GET', '/api/me'); if (r.data && r.data.status !== 'under_review') { db.data[db.session] = r.data; toast(r.data.status === 'verified' ? 'Your property is verified and live!' : 'Your application needs attention', r.data.status === 'verified' ? 'ok' : 'error'); render(); } } catch (e) { /* retry next tick */ }
    }, 20000));
  }
};

function greet() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }

VIEWS.home = () => {
  const d = od();
  if (d.status !== 'verified') return shell(reviewCard(d), 'home');
  const s = stats(d), max = Math.max(1, ...s.days.map(x => x.rev));
  const low = d.wallet.balance < 1000;
  const bookingItem = (b, kind) => `<div class="t-item" data-action="open-booking" data-id="${b.id}"><span class="tag ${kind}">${ic(kind === 'in' ? 'down' : 'up', 20)}</span><div style="flex:1;min-width:0"><b>${esc(b.guest)}</b><small>Room ${b.room} · ${b.type} · ${b.nights}N</small></div><span class="chip ${b.pay}">${b.pay === 'prepaid' ? 'Prepaid' : 'Pay at hotel'}</span></div>`;
  const upcoming = d.bookings.filter(b => b.status === 'confirmed').sort((a, b) => a.checkin.localeCompare(b.checkin)).slice(0, 3);
  return shell(`
    <div class="hello"><h1>${greet()}, ${esc(d.profile.fullName.split(' ')[0])}</h1><p>${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} · ${esc(d.property.name)} is ${d.property.acceptBookings ? '<b style="color:var(--green)">accepting bookings</b>' : '<b style="color:var(--red)">paused</b>'}</p></div>
    ${low ? `<div class="banner warn mt">${ic('wallet', 20)}<div><b>Wallet balance is low (${inr(d.wallet.balance)})</b>Platform fees for pay-at-hotel bookings are deducted at check-in. <a href="#/wallet"><b>Recharge now</b></a></div></div>` : ''}
    <div class="quick">
      <button class="q-item" data-action="new-booking"><span class="qi">${ic('plus', 22)}</span>New booking</button>
      <button class="q-item" data-action="add-money"><span class="qi">${ic('wallet', 22)}</span>Add money</button>
      <a class="q-item" href="#/property"><span class="qi">${ic('rupee', 22)}</span>Update rates</a>
      <a class="q-item" href="#/bookings"><span class="qi">${ic('calendar', 22)}</span>Bookings</a>
    </div>
    <div class="stats">
      <div class="stat hot"><small>${ic('wallet', 16)} Wallet balance</small><b>${inr(d.wallet.balance)}</b><button class="btn" data-action="add-money">Add money</button></div>
      <div class="stat"><small>${ic('down', 16)} Today’s check-ins</small><b>${s.arrivals.length}</b><span>${s.departures.length} check-out${s.departures.length === 1 ? '' : 's'} due</span></div>
      <div class="stat"><small>${ic('bed', 16)} Occupancy</small><b>${s.occupancy}%</b><span>${s.inHouse.length} of ${s.rooms} rooms occupied</span></div>
      <div class="stat"><small>${ic('trend', 16)} Earnings · 30 days</small><b>${inr(s.net)}</b><span>${inr(s.gross)} gross</span></div>
    </div>
    <div class="two">
      <div class="card"><div class="row between"><div><h3>Revenue · last 7 days</h3><p class="sub" style="margin:0">Room revenue per night</p></div></div>
        <div class="chart">${s.days.map(x => `<div class="bar ${x.today ? 'today' : ''}"><em>${x.rev ? Math.round(x.rev / 1000 * 10) / 10 + 'k' : ''}</em><i style="height:${Math.max(3, Math.round(x.rev / max * 100))}%"></i><small>${x.today ? 'Today' : fmtDay(x.day)}</small></div>`).join('')}</div></div>
      <div class="card"><h3>Today</h3><p class="sub">Arrivals and departures</p><div class="today-list">
        ${s.arrivals.map(b => bookingItem(b, 'in')).join('')}${s.departures.map(b => bookingItem(b, 'out')).join('')}
        ${!s.arrivals.length && !s.departures.length ? '<p class="muted">No arrivals or departures today.</p>' : ''}</div></div>
    </div>
    <div class="sec-head"><h2>Upcoming bookings</h2><a class="link" href="#/bookings">View all</a></div>
    <div class="blist">${upcoming.map(bookingCard).join('') || emptyState('calendar', 'No upcoming bookings', 'New bookings will appear here.')}</div>`, 'home');
};
