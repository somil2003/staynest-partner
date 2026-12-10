'use strict';
/* ==========================================================================
   StayNest Partner — core: config, helpers, icons, storage, demo seed
   Data lives on the server (Turso). The browser keeps an in-memory copy and syncs it via /api/data.
   ========================================================================== */
const CFG = {
  brand: 'StayNest Partner',
  platformFee: 0.10,          // commission on pay-at-hotel bookings, deducted from wallet at check-in
  minRecharge: 500,
  maxRecharge: 100000,
  demoOtp: null,              // set by the server (/api/config) only when OTP_MODE=demo
  demoEnabled: false, demoSeed: false,
  autoApprove: false,         // set by the server: demo-only self-approval
  approvalSeconds: 15,
  welcomeBonus: 2000,
  supportPhone: '1800-000-0000',
  supportEmail: 'partners@staynest.example',
};

const ACTIONS = {}, FORMS = {}, VIEWS = {}, CHANGES = {}, AFTER = {}, INPUTS = {};
const UI = { bookTab: 'upcoming', q: '', txFilter: 'all', gal: 0, payMethod: 'upi', amount: 2000 };
let timers = [];
const clearTimers = () => { timers.forEach(t => { clearInterval(t); clearTimeout(t); }); timers = []; };

/* ---------- helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const iso = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
const todayISO = () => iso(new Date());
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const fmtDate = s => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const fmtDateY = s => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtDay = s => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short' });
const fmtTs = t => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const nightsBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
const uid = p => p + Math.random().toString(36).slice(2, 8).toUpperCase();
const mask = (s, keep = 4) => s ? '•'.repeat(Math.max(0, String(s).length - keep)) + String(s).slice(-keep) : '—';
const val = (fd, k) => (fd.get(k) || '').toString().trim();
const isPhone = s => /^[6-9]\d{9}$/.test(s);
const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const go = n => { const h = '#/' + n; if (location.hash === h) render(); else location.hash = h; };
const initials = n => (n || '?').split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();

/* ---------- icons ---------- */
const ICON = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  wallet: '<path d="M20 12V8H6a2 2 0 0 1 0-4h12v4"/><path d="M4 6v12a2 2 0 0 0 2 2h14v-4"/><path d="M18 12a2 2 0 0 0 0 4h4v-4z"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  mail: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
  trend: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
  chevron: '<polyline points="9 18 15 12 9 6"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  bed: '<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>',
  pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  card: '<rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
  rupee: '<path d="M6 3h12"/><path d="M6 8h12"/><path d="M6 13l8.5 8"/><path d="M6 13h3a5 5 0 0 0 0-10"/>',
  down: '<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>',
  up: '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
};
const ic = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n] || ''}</svg>`;

const logoMark = (s = 36) => `<svg width="${s}" height="${s}" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="12" fill="#C0272D"/><path d="M10 25 24 12l14 13" fill="none" stroke="#FFF4E0" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 26v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-9" fill="none" stroke="#FFF4E0" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 37v-7a5 5 0 0 1 10 0v7" fill="#FFF4E0"/></svg>`;
const brand = () => `<a class="brand" href="#/">${logoMark(36)}<div><b>StayNest</b><small>Partner</small></div></a>`;

/* ---------- illustrated demo photos (SVG, no external files) ---------- */
function sceneBody(k) {
  let b = '';
  if (k === 'front') {
    b += '<rect width="800" height="500" fill="#F6E9D2"/><circle cx="680" cy="86" r="42" fill="#F2C7A5"/><rect y="410" width="800" height="90" fill="#DCC49B"/><rect x="180" y="120" width="440" height="290" rx="10" fill="#FFF9EE" stroke="#C0272D" stroke-width="6"/><rect x="180" y="120" width="440" height="52" rx="10" fill="#C0272D"/><text x="400" y="156" font-family="Georgia,serif" font-size="26" fill="#FFF9EE" text-anchor="middle" font-weight="700">SUNRISE RESIDENCY</text>';
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) b += `<rect x="${210 + c * 100}" y="${195 + r * 67}" width="60" height="50" rx="6" fill="#F0D9B5" stroke="#B3261E" stroke-width="3"/>`;
    b += '<rect x="360" y="335" width="80" height="75" rx="6" fill="#9E1D22"/><circle cx="130" cy="380" r="34" fill="#9BB78A"/><circle cx="680" cy="385" r="30" fill="#9BB78A"/>';
  } else if (k === 'room') {
    b += '<rect width="800" height="500" fill="#F3E4CB"/><rect y="380" width="800" height="120" fill="#D8BF95"/><rect x="560" y="70" width="160" height="170" rx="8" fill="#FFF7E8" stroke="#B3261E" stroke-width="5"/><line x1="640" y1="70" x2="640" y2="240" stroke="#B3261E" stroke-width="4"/><rect x="120" y="215" width="420" height="60" rx="12" fill="#9E1D22"/><rect x="120" y="250" width="420" height="150" rx="14" fill="#C0272D"/><rect x="150" y="238" width="110" height="40" rx="12" fill="#FFF3E0"/><rect x="290" y="238" width="110" height="40" rx="12" fill="#FFF3E0"/><rect x="120" y="318" width="420" height="62" rx="10" fill="#E5A59F"/><rect x="570" y="320" width="70" height="80" rx="6" fill="#8A5A44"/><path d="M585 320l10-50h20l10 50z" fill="#F0B37E"/>';
  } else if (k === 'lobby') {
    b += '<rect width="800" height="500" fill="#F4E7D0"/><rect y="390" width="800" height="110" fill="#D9C197"/><rect x="230" y="270" width="340" height="120" rx="12" fill="#C0272D"/><rect x="220" y="250" width="360" height="30" rx="8" fill="#9E1D22"/><rect x="60" y="200" width="30" height="190" fill="#8A5A44"/><circle cx="75" cy="190" r="48" fill="#8FAE7E"/><rect x="710" y="220" width="30" height="170" fill="#8A5A44"/><circle cx="725" cy="210" r="44" fill="#8FAE7E"/><line x1="300" y1="0" x2="300" y2="80" stroke="#8A5A44" stroke-width="3"/><circle cx="300" cy="95" r="22" fill="#F0B37E"/><line x1="500" y1="0" x2="500" y2="80" stroke="#8A5A44" stroke-width="3"/><circle cx="500" cy="95" r="22" fill="#F0B37E"/>';
  } else {
    b += '<rect width="800" height="500" fill="#F7ECDD"/><g stroke="#E6D3B3" stroke-width="2">' + Array.from({ length: 9 }, (_, i) => `<line x1="${i * 100}" y1="0" x2="${i * 100}" y2="500"/>`).join('') + '</g><rect x="110" y="270" width="400" height="120" rx="40" fill="#FFF9EE" stroke="#C0272D" stroke-width="6"/><rect x="130" y="290" width="360" height="70" rx="30" fill="#EAD7B9"/><rect x="560" y="250" width="120" height="140" rx="8" fill="#FFF9EE" stroke="#B3261E" stroke-width="5"/><circle cx="620" cy="320" r="30" fill="#F0D9B5" stroke="#B3261E" stroke-width="4"/><rect x="140" y="130" width="180" height="90" rx="10" fill="#FFF3E0" stroke="#B3261E" stroke-width="4"/>';
  }
  return b;
}
const scene = k => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">${sceneBody(k)}</svg>`);

/* ---------- reference data ---------- */
const STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
const PROP_TYPES = ['Hotel', 'Budget Hotel', 'Guest House', 'Homestay', 'Resort', 'Villa', 'Apartment', 'Hostel', 'Farmhouse'];
const AMENITIES = ['Free Wi-Fi', 'AC', 'TV', 'Power Backup', 'Hot Water', 'Parking', 'Breakfast', 'Elevator', 'CCTV', 'Reception 24x7', 'Room Service', 'Laundry', 'Fire Safety', 'Swimming Pool', 'Restaurant', 'Pet Friendly'];
const ID_TYPES = {
  aadhaar: { label: 'Aadhaar Card', re: /^[2-9]\d{11}$/, hint: '12-digit Aadhaar number', back: true },
  pan: { label: 'PAN Card', re: /^[A-Z]{5}\d{4}[A-Z]$/, hint: 'Format: ABCDE1234F', back: false },
  voter: { label: 'Voter ID (EPIC)', re: /^[A-Z]{3}\d{7}$/, hint: 'Format: ABC1234567', back: true },
  passport: { label: 'Passport', re: /^[A-Z]\d{7}$/, hint: 'Format: A1234567', back: false },
  dl: { label: 'Driving Licence', re: /^[A-Z]{2}\d{13}$/, hint: 'Format: UP1420110012345 (state code + 13 digits)', back: true },
};
const BANKS = ['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Punjab National Bank', 'Bank of Baroda', 'Kotak Mahindra Bank', 'Canara Bank', 'Union Bank of India', 'IndusInd Bank', 'Yes Bank', 'IDFC FIRST Bank', 'Other'];

/* ---------- Store: in-memory cache, persisted to the server (Turso) ---------- */
const db = { users: [], data: {}, session: null };
const HDR = { 'X-Requested-With': 'staynest' };
async function api(method, url, body) {
  let res;
  try {
    res = await fetch(url, { method, credentials: 'same-origin', headers: body === undefined ? HDR : { ...HDR, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) { throw new Error('Cannot reach the server. Check your internet connection and try again.'); }
  let j = null; try { j = await res.json(); } catch (e) { /* no body */ }
  if (!res.ok) { const err = new Error((j && j.error) || 'Something went wrong. Please try again.'); err.status = res.status; err.field = j && j.field; throw err; }
  return j;
}
function adopt(r) {                       // load a server session into the cache; returns true if the owner record is brand new
  db.users = [r.user]; db.session = r.user.id; db.data = {};
  db.data[r.user.id] = r.data || newOwner(r.user);
  return !r.data;
}
function resetSession() { db.users = []; db.data = {}; db.session = null; dirty = false; clearTimeout(saveTimer); }
let saveTimer = null, saving = false, dirty = false;
function save() { if (!db.session) return true; dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(flush, 500); return true; }
async function flush() {
  clearTimeout(saveTimer); if (!dirty || !db.session) return;
  if (saving) { saveTimer = setTimeout(flush, 300); return; }
  dirty = false; saving = true;
  try { const r = await api('PUT', '/api/data', { data: od() }); if (r && r.status && od() && od().status !== r.status) od().status = r.status; }
  catch (e) {
    dirty = true;
    if (e.status === 401) { resetSession(); toast('Your session expired. Please log in again.', 'error'); go('login'); }
    else toast(e.message, 'error');
  } finally { saving = false; }
}
window.addEventListener('pagehide', () => {
  if (dirty && db.session) { try { fetch('/api/data', { method: 'PUT', keepalive: true, credentials: 'same-origin', headers: { ...HDR, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: od() }) }); } catch (e) { /* best effort */ } }
});
const me = () => db.users.find(u => u.id === db.session) || null;
const od = () => db.data[db.session];

function newOwner(u) {
  return {
    status: 'draft', step: 0, maxStep: 0,
    profile: { fullName: u.name }, kyc: { idType: 'aadhaar' },
    property: { type: '', amenities: [], checkin: '12:00', checkout: '11:00', acceptBookings: true, phone: u.phone,
      types: [{ name: 'Standard', count: '', price: '' }, { name: 'Deluxe', count: '', price: '' }, { name: 'Suite', count: '', price: '' }] },
    docs: {}, images: [], bank: {}, consent: {},
    wallet: { balance: 0 }, tx: [], bookings: [], notes: [], tickets: [],
    settings: { push: true, sms: true, email: false, lang: 'English' },
  };
}
function note(d, title, body) { d.notes.unshift({ id: uid('N'), title, body, ts: Date.now(), read: false }); }
function credit(d, amount, title, ref) { d.tx.unshift({ id: uid('T'), type: 'credit', title, amount, ts: Date.now(), ref: ref || uid('TXN') }); d.wallet.balance += amount; }
function debit(d, amount, title, ref) { d.tx.unshift({ id: uid('T'), type: 'debit', title, amount, ts: Date.now(), ref: ref || uid('TXN') }); d.wallet.balance -= amount; }
const feeOf = b => Math.round(b.amount * CFG.platformFee);

/* ---------- demo seed ---------- */
const GUESTS = [['Aarav Sharma', '9811122233'], ['Priya Nair', '9822233344'], ['Mohit Gupta', '9833344455'], ['Sneha Iyer', '9844455566'], ['Vikram Singh', '9855566677'], ['Ananya Das', '9866677788'], ['Karan Mehta', '9877788899'], ['Fatima Khan', '9888899900'], ['Rohit Yadav', '9899900011'], ['Neha Kapoor', '9810011122'], ['Imran Ali', '9821122233'], ['Divya Menon', '9832233344'], ['Suresh Patel', '9843344455'], ['Lakshmi Rao', '9854455566']];
function seedBookings(types) {
  const T = (types && types.some(t => +t.count > 0)) ? types : [{ name: 'Standard', count: 8, price: 1499 }, { name: 'Deluxe', count: 6, price: 2199 }, { name: 'Suite', count: 2, price: 3499 }];
  const usable = T.map((t, i) => ({ ...t, i })).filter(t => +t.count > 0);
  const today = todayISO();
  // [guest, typeSlot, startOffset, nights, guests, pay, source, status]
  const S = [
    [0, 0, -1, 3, 2, 'prepaid', 'StayNest App', 'checked_in'], [1, 1, -2, 3, 2, 'pay_at_hotel', 'Walk-in', 'checked_in'], [2, 0, -2, 2, 1, 'prepaid', 'Corporate', 'checked_in'],
    [3, 1, 0, 2, 2, 'prepaid', 'StayNest App', 'confirmed'], [4, 0, 0, 1, 1, 'pay_at_hotel', 'StayNest App', 'confirmed'], [5, 0, 2, 2, 3, 'prepaid', 'StayNest App', 'confirmed'],
    [6, 1, 4, 3, 2, 'pay_at_hotel', 'Partner OTA', 'confirmed'], [7, 2, 9, 2, 2, 'prepaid', 'StayNest App', 'confirmed'], [8, 0, 14, 4, 4, 'prepaid', 'Corporate', 'confirmed'],
    [9, 0, -5, 2, 2, 'prepaid', 'StayNest App', 'completed'], [10, 1, -8, 3, 2, 'pay_at_hotel', 'Walk-in', 'completed'], [11, 0, -12, 1, 1, 'pay_at_hotel', 'StayNest App', 'completed'],
    [12, 2, -15, 2, 2, 'prepaid', 'StayNest App', 'completed'], [13, 1, -20, 3, 3, 'prepaid', 'Partner OTA', 'completed'], [0, 0, -26, 2, 2, 'pay_at_hotel', 'Walk-in', 'completed'],
    [4, 0, 3, 2, 2, 'prepaid', 'StayNest App', 'cancelled'], [5, 1, 6, 1, 1, 'prepaid', 'StayNest App', 'cancelled'],
  ];
  const used = {};
  return S.map((s, k) => {
    const t = usable[s[1] % usable.length]; const [g, ph] = GUESTS[s[0]];
    used[t.i] = (used[t.i] || 0) + 1;
    const room = (t.i + 1) * 100 + 1 + ((used[t.i] - 1) % Math.max(1, +t.count));
    const checkin = addDays(today, s[2]), n = s[3], rate = +t.price || 1500;
    const b = { id: 'SN' + (24100 + k * 37 + 11), guest: g, phone: ph, type: t.name, room, checkin, checkout: addDays(checkin, n), nights: n, guests: s[4], rate, amount: rate * n,
      pay: s[5], source: s[6], status: s[7], createdAt: Date.now() - (k + 2) * 36e5 * 7, idVerified: s[7] === 'checked_in' || s[7] === 'completed', feeDone: s[7] === 'checked_in' || s[7] === 'completed', demo: true };
    if (s[7] === 'completed') b.completedAt = new Date(addDays(checkin, n) + 'T11:00:00').getTime();
    if (s[7] === 'cancelled') { b.cancelledAt = Date.now() - 864e5; b.cancelReason = k % 2 ? 'Booked elsewhere' : 'Change of plans'; b.refund = s[5] === 'prepaid' ? b.amount : 0; }
    return b;
  });
}
function seedOwner(u) {
  const d = newOwner(u);
  d.status = 'verified'; d.step = 5; d.maxStep = 5; d.verifiedAt = Date.now() - 864e5 * 40; d.submittedAt = d.verifiedAt - 864e5;
  d.profile = { fullName: 'Rahul Verma', dob: '1986-04-12', gender: 'Male', address: '14, Mall Road, Civil Lines', city: 'Kanpur', state: 'Uttar Pradesh', pincode: '208001', photo: null };
  d.kyc = { idType: 'aadhaar', idNumber: '498712345678', panNumber: 'ABCPV1234F', idFront: { name: 'aadhaar-front.jpg', data: null }, idBack: { name: 'aadhaar-back.jpg', data: null }, selfie: { name: 'selfie.jpg', data: null } };
  d.property = { name: 'Sunrise Residency', type: 'Hotel', description: 'A friendly, family-run hotel in the heart of the city with spotless rooms, 24x7 reception, and a rooftop breakfast area. 5 minutes from the railway station and the main market.', address: '14, Mall Road, Civil Lines', landmark: 'Near City Mall', city: 'Kanpur', state: 'Uttar Pradesh', pincode: '208001', phone: '9876543210', gst: '09ABCPV1234F1Z5', checkin: '12:00', checkout: '11:00', acceptBookings: true, rating: 4.4, reviews: 182,
    amenities: ['Free Wi-Fi', 'AC', 'TV', 'Power Backup', 'Hot Water', 'Parking', 'Breakfast', 'CCTV', 'Reception 24x7', 'Room Service'],
    types: [{ name: 'Standard', count: 8, price: 1499 }, { name: 'Deluxe', count: 6, price: 2199 }, { name: 'Suite', count: 2, price: 3499 }] };
  d.docs = { ownership: { name: 'property-ownership-deed.pdf', type: 'application/pdf', size: 482113, data: null }, licence: { name: 'trade-licence-2026.pdf', type: 'application/pdf', size: 233221, data: null }, police: { name: 'police-verification.pdf', type: 'application/pdf', size: 120311, data: null }, gstCert: { name: 'gst-certificate.pdf', type: 'application/pdf', size: 98011, data: null } };
  d.images = ['front', 'room', 'lobby', 'bath'].map(k => ({ name: k + '.svg', data: scene(k) }));
  d.bank = { holder: 'Rahul Verma', account: '501002345678', ifsc: 'HDFC0001234', bankName: 'HDFC Bank', upi: 'rahul@okhdfc' };
  d.bookings = seedBookings(d.property.types);
  const t0 = Date.now(); const ev = [];
  ev.push({ type: 'credit', title: 'Wallet recharge · UPI', amount: 10000, ts: t0 - 864e5 * 28, ref: 'TXN8A41C2' });
  ev.push({ type: 'credit', title: 'Wallet recharge · Card', amount: 5000, ts: t0 - 864e5 * 9, ref: 'TXN5D90B7' });
  ev.push({ type: 'credit', title: 'Welcome bonus', amount: 1000, ts: t0 - 864e5 * 38, ref: 'BONUS' });
  d.bookings.filter(b => b.pay === 'pay_at_hotel' && b.feeDone).forEach(b => ev.push({ type: 'debit', title: `Platform fee · ${b.guest} (#${b.id})`, amount: feeOf(b), ts: new Date(b.checkin + 'T14:00:00').getTime(), ref: b.id }));
  ev.sort((a, b) => b.ts - a.ts).forEach((e, i) => d.tx.push({ id: 'T' + i, ...e }));
  d.wallet.balance = d.tx.reduce((s, t) => s + (t.type === 'credit' ? t.amount : -t.amount), 0);
  note(d, 'Welcome back, Rahul', 'You have guests arriving today. Review upcoming bookings to be ready.');
  note(d, 'Wallet top-up received', '₹5,000 was added to your wallet.');
  note(d, 'New booking', 'Priya Nair booked a Deluxe room for 2 nights.');
  return d;
}
async function createDemo() {
  const r = await api('POST', '/api/demo');   // private, throw-away account per visitor
  adopt(r); const u = me(); db.data[u.id] = seedOwner(u); save(); await flush();
  return u;
}

/* ---------- file reading: images are compressed in the browser, then everything is uploaded to the server ---------- */
async function uploadBlob(blob, name) {
  let r;
  try { r = await fetch('/api/files', { method: 'POST', credentials: 'same-origin', headers: { ...HDR, 'Content-Type': blob.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(name) }, body: blob }); }
  catch (e) { throw new Error('Upload failed. Check your connection and try again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Upload failed. Please try again.');
  return j;
}
function readFile(file, { pdf = false } = {}) {
  return new Promise((res, rej) => {
    if (file.size > 5 * 1024 * 1024) return rej(new Error('That file is larger than 5 MB.'));
    const isImg = file.type.startsWith('image/'), isPdf = file.type === 'application/pdf';
    if (!isImg && !(pdf && isPdf)) return rej(new Error(pdf ? 'Please upload an image or a PDF.' : 'Please upload an image (JPG or PNG).'));
    const rec = { name: file.name, at: Date.now() };
    if (isPdf) {
      return uploadBlob(file, file.name).then(j => { Object.assign(rec, { fileId: j.id, size: j.size, type: j.mime, data: null }); res(rec); }, rej);
    }
    const fr = new FileReader();
    fr.onerror = () => rej(new Error('Could not read that file.'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => rej(new Error('That image format is not supported. Please use JPG or PNG.'));
      img.onload = () => {
        const max = 1400, k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(blob => {
          if (!blob) return rej(new Error('Could not process that image.'));
          uploadBlob(blob, file.name.replace(/\.[^.]+$/, '') + '.jpg').then(j => { Object.assign(rec, { fileId: j.id, size: j.size, type: j.mime, data: j.url }); res(rec); }, rej);
        }, 'image/jpeg', .82);
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
