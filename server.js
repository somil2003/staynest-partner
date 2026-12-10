'use strict';
const express = require('express');
const helmet = require('helmet');
const crypto = require('crypto');
const path = require('path');
const { db, q, init, isRemote } = require('./db');
const { sendSms } = require('./sms');

/* ---------- config ---------- */
const PROD = process.env.NODE_ENV === 'production';
const PORT = +process.env.PORT || 3000;
const OTP_MODE = process.env.OTP_MODE || 'demo';             // demo | log | sms
const DEMO_OTP = '123456';
const DEMO_ENABLED = (process.env.DEMO_ENABLED || 'true') === 'true';
const AUTO_APPROVE = (process.env.AUTO_APPROVE || 'true') === 'true';   // demo only: lets clients see approval without an admin
const APPROVAL_SECONDS = +process.env.APPROVAL_SECONDS || 15;
const WELCOME_BONUS = +process.env.WELCOME_BONUS || 2000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const SECRET = process.env.APP_SECRET || (PROD ? '' : 'dev-only-secret');
if (!SECRET) { console.error('APP_SECRET must be set in production.'); process.exit(1); }
if (PROD && OTP_MODE === 'demo') console.warn('[warn] OTP_MODE=demo: anyone can sign up with OTP 123456. Fine for a client demo, not for real owners.');
if (PROD && AUTO_APPROVE) console.warn('[warn] AUTO_APPROVE=true: demo accounts can approve themselves. Set false for real KYC.');

const COOKIE = 'sn_session';
const SESSION_MS = 30 * 864e5;
const now = () => Date.now();
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const rid = p => p + crypto.randomBytes(6).toString('hex').toUpperCase();
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/* ---------- validation (mirrors the client; the server is the source of truth) ---------- */
const isPhone = s => /^[6-9]\d{9}$/.test(s);
const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 120;
const pwStrong = p => typeof p === 'string' && p.length >= 8 && p.length <= 128 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p);
const validName = s => typeof s === 'string' && s.trim().length >= 3 && s.length <= 80 && /^[A-Za-z .'-]+$/.test(s.trim());
class HttpError extends Error { constructor(status, message, field) { super(message); this.status = status; this.field = field; } }
const bad = (msg, field) => new HttpError(400, msg, field);

/* ---------- password hashing (scrypt) ---------- */
const scrypt = (p, salt) => new Promise((res, rej) => crypto.scrypt(p, salt, 64, (e, k) => e ? rej(e) : res(k)));
async function hashPw(p) { const salt = crypto.randomBytes(16); return salt.toString('hex') + ':' + (await scrypt(p, salt)).toString('hex'); }
async function checkPw(p, stored) {
  const [s, h] = String(stored).split(':'); if (!s || !h) return false;
  return crypto.timingSafeEqual(await scrypt(p, Buffer.from(s, 'hex')), Buffer.from(h, 'hex'));
}

/* ---------- tiny rate limiter (per instance) ---------- */
const hits = new Map();
function limit(name, max, windowMs) {
  return (req, res, next) => {
    const k = name + ':' + req.ip, t = now(); const e = hits.get(k);
    if (!e || e.reset < t) { hits.set(k, { n: 1, reset: t + windowMs }); return next(); }
    if (++e.n > max) return next(new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.'));
    next();
  };
}
setInterval(() => { const t = now(); for (const [k, v] of hits) if (v.reset < t) hits.delete(k); }, 60000).unref();

/* ---------- OTP ---------- */
const otpHash = (kind, key, code) => sha(`${kind}:${key}:${code}:${SECRET}`);
async function issueOtp(kind, key, payload, phone) {
  const prev = (await q('SELECT created_at FROM otps WHERE kind=? AND key=?', [kind, key])).rows[0];
  if (prev && now() - Number(prev.created_at) < 25000) throw new HttpError(429, 'Please wait a few seconds before requesting another OTP.');
  const code = OTP_MODE === 'demo' ? DEMO_OTP : String(crypto.randomInt(100000, 1000000));
  await q(`INSERT INTO otps(kind,key,payload,otp_hash,expires_at,tries,created_at) VALUES(?,?,?,?,?,0,?)
           ON CONFLICT(kind,key) DO UPDATE SET payload=excluded.payload, otp_hash=excluded.otp_hash, expires_at=excluded.expires_at, tries=0, created_at=excluded.created_at`,
    [kind, key, JSON.stringify(payload || {}), otpHash(kind, key, code), now() + 10 * 60000, now()]);
  if (OTP_MODE === 'log') console.log(`[otp] ${kind} ${phone}: ${code}`);
  else if (OTP_MODE === 'sms') await sendSms(phone, `${code} is your StayNest Partner verification code. Valid for 10 minutes. Do not share it.`);
}
async function consumeOtp(kind, key, code) {
  const r = (await q('SELECT * FROM otps WHERE kind=? AND key=?', [kind, key])).rows[0];
  if (!r || Number(r.expires_at) < now()) throw new HttpError(410, 'This OTP has expired. Please request a new one.', 'otp');
  if (Number(r.tries) >= 5) { await q('DELETE FROM otps WHERE kind=? AND key=?', [kind, key]); throw new HttpError(429, 'Too many wrong attempts. Please start again.', 'otp'); }
  if (!safeEq(otpHash(kind, key, String(code || '')), r.otp_hash)) {
    await q('UPDATE otps SET tries=tries+1 WHERE kind=? AND key=?', [kind, key]);
    throw new HttpError(400, 'Incorrect OTP. Please try again.', 'otp');
  }
  await q('DELETE FROM otps WHERE kind=? AND key=?', [kind, key]);
  return JSON.parse(r.payload || '{}');
}
const otpHint = () => OTP_MODE === 'demo' ? DEMO_OTP : undefined;

/* ---------- sessions ---------- */
const readCookie = (req, name) => { const m = (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(name + '=')); return m ? decodeURIComponent(m.slice(name.length + 1)) : null; };
async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await q('INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)', [sha(token), userId, now() + SESSION_MS, now()]);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge: SESSION_MS, path: '/' });
}
async function loadUser(req) {
  const t = readCookie(req, COOKIE); if (!t) return null;
  const r = (await q(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?`, [sha(t), now()])).rows[0];
  return r || null;
}
const publicUser = u => ({ id: u.id, name: u.name, phone: u.phone, email: u.email, demo: !!Number(u.is_demo) });
const requireAuth = wrap(async (req, res, next) => {
  const u = await loadUser(req); if (!u) throw new HttpError(401, 'Please log in.');
  req.user = u; next();
});
function wrap(fn) { return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next); }

/* ---------- owner document helpers ---------- */
async function getDoc(userId) {
  const r = (await q('SELECT json FROM owner_data WHERE user_id=?', [userId])).rows[0];
  return r ? JSON.parse(r.json) : null;
}
async function putDoc(userId, doc) {
  const json = JSON.stringify(doc);
  await q(`INSERT INTO owner_data(user_id,json,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET json=excluded.json, updated_at=excluded.updated_at`, [userId, json, now()]);
  return json;
}
const dataFor = async u => { const d = await getDoc(u.id); if (d) d.status = u.kyc_status; return d; };

async function applyApproval(userId) {
  const doc = await getDoc(userId); if (!doc) throw new HttpError(409, 'No application data found.');
  doc.status = 'verified'; doc.verifiedAt = now(); doc.rejectReason = '';
  doc.wallet = doc.wallet || { balance: 0 }; doc.tx = doc.tx || []; doc.notes = doc.notes || [];
  if (!doc.tx.some(t => t.ref === 'BONUS') && WELCOME_BONUS > 0) {
    doc.tx.unshift({ id: rid('T'), type: 'credit', title: 'Welcome bonus', amount: WELCOME_BONUS, ts: now(), ref: 'BONUS' });
    doc.wallet.balance = (Number(doc.wallet.balance) || 0) + WELCOME_BONUS;
    doc.notes.unshift({ id: rid('N'), title: 'Welcome bonus credited', body: `₹${WELCOME_BONUS.toLocaleString('en-IN')} has been added to your wallet.`, ts: now(), read: false });
  }
  doc.notes.unshift({ id: rid('N'), title: 'You are verified!', body: 'Your property is now live.', ts: now(), read: false });
  await putDoc(userId, doc); await q(`UPDATE users SET kyc_status='verified' WHERE id=?`, [userId]);
  return doc;
}
async function applyRejection(userId, reason) {
  const doc = await getDoc(userId); if (!doc) throw new HttpError(409, 'No application data found.');
  doc.status = 'rejected'; doc.rejectReason = String(reason || 'Some details could not be verified.').slice(0, 300); doc.step = 1; doc.maxStep = 5;
  (doc.notes = doc.notes || []).unshift({ id: rid('N'), title: 'Verification needs attention', body: doc.rejectReason, ts: now(), read: false });
  await putDoc(userId, doc); await q(`UPDATE users SET kyc_status='rejected' WHERE id=?`, [userId]);
  return doc;
}

/* ---------- app ---------- */
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    fontSrc: ['https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:', 'blob:'], connectSrc: ["'self'"],
    objectSrc: ["'none'"], frameAncestors: ["'self'"], baseUri: ["'self'"], formAction: ["'self'"],
  } },
  crossOriginEmbedderPolicy: false,
}));
app.use((req, res, next) => { if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store'); next(); });

/* CSRF defence: every state-changing request must carry a custom header (cross-site forms/fetches can't send it) */
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-requested-with') !== 'staynest' && !req.path.startsWith('/admin/')) return next(new HttpError(403, 'Blocked request.'));
  next();
});
const json = express.json({ limit: '2mb' });
const bigJson = express.json({ limit: '8mb' });

app.get('/api/health', wrap(async (req, res) => { await q('SELECT 1'); res.json({ ok: true, db: isRemote ? 'turso' : 'local-file' }); }));
app.get('/api/config', (req, res) => res.json({
  demoOtp: otpHint() || null, demoEnabled: DEMO_ENABLED, demoSeed: DEMO_ENABLED, autoApprove: AUTO_APPROVE, approvalSeconds: APPROVAL_SECONDS, welcomeBonus: WELCOME_BONUS,
}));

app.get('/api/me', requireAuth, wrap(async (req, res) => res.json({ user: publicUser(req.user), data: await dataFor(req.user) })));

/* ----- sign up ----- */
app.post('/api/signup/start', limit('signup', 15, 15 * 60000), json, wrap(async (req, res) => {
  const b = req.body || {}; const name = String(b.name || '').trim(), phone = String(b.phone || '').replace(/\D/g, ''), email = String(b.email || '').trim().toLowerCase(), pw = b.password;
  if (!validName(name)) throw bad('Enter your full name (letters only).', 'name');
  if (!isPhone(phone)) throw bad('Enter a valid 10-digit mobile number.', 'phone');
  if (!isEmail(email)) throw bad('Enter a valid email address.', 'email');
  if (!pwStrong(pw)) throw bad('Use 8+ characters with upper-case, lower-case and a number.', 'password');
  if ((await q('SELECT 1 FROM users WHERE phone=?', [phone])).rows.length) throw new HttpError(409, 'This mobile number is already registered.', 'phone');
  if ((await q('SELECT 1 FROM users WHERE email=?', [email])).rows.length) throw new HttpError(409, 'This email is already registered.', 'email');
  await issueOtp('signup', phone, { name, phone, email, pass: await hashPw(pw) }, phone);
  res.json({ ok: true, demoOtp: otpHint() });
}));
app.post('/api/signup/resend', limit('resend', 10, 15 * 60000), json, wrap(async (req, res) => {
  const phone = String((req.body || {}).phone || '').replace(/\D/g, '');
  const r = (await q(`SELECT payload FROM otps WHERE kind='signup' AND key=?`, [phone])).rows[0];
  if (!r) throw new HttpError(410, 'Your sign-up session expired. Please start again.');
  await issueOtp('signup', phone, JSON.parse(r.payload), phone); res.json({ ok: true, demoOtp: otpHint() });
}));
app.post('/api/signup/verify', limit('verify', 20, 15 * 60000), json, wrap(async (req, res) => {
  const b = req.body || {}; const phone = String(b.phone || '').replace(/\D/g, '');
  const p = await consumeOtp('signup', phone, b.otp);
  const id = rid('U');
  try { await q('INSERT INTO users(id,name,phone,email,pass_hash,created_at) VALUES(?,?,?,?,?,?)', [id, p.name, p.phone, p.email, p.pass, now()]); }
  catch (e) { throw new HttpError(409, 'This mobile number or email is already registered.'); }
  await startSession(res, id);
  const u = (await q('SELECT * FROM users WHERE id=?', [id])).rows[0];
  res.json({ user: publicUser(u), data: null });
}));

/* ----- login / logout ----- */
app.post('/api/login', limit('login', 20, 15 * 60000), json, wrap(async (req, res) => {
  const b = req.body || {}; const ident = String(b.ident || '').trim(); const digits = ident.replace(/\D/g, '').slice(-10);
  if (!ident || !b.password) throw bad('Enter your details.');
  const u = (await q('SELECT * FROM users WHERE is_demo=0 AND (email=? OR (phone=? AND ?=1))', [ident.toLowerCase(), digits, isPhone(digits) ? 1 : 0])).rows[0];
  const ok = u && await checkPw(String(b.password), u.pass_hash);
  if (!ok) throw new HttpError(401, 'Incorrect details. Please check and try again.', 'password');
  await startSession(res, u.id); res.json({ user: publicUser(u), data: await dataFor(u) });
}));
app.post('/api/logout', wrap(async (req, res) => {
  const t = readCookie(req, COOKIE); if (t) await q('DELETE FROM sessions WHERE token_hash=?', [sha(t)]);
  res.clearCookie(COOKIE, { path: '/' }); res.json({ ok: true });
}));

/* ----- forgot password (never reveals whether an account exists) ----- */
app.post('/api/forgot/start', limit('forgot', 10, 15 * 60000), json, wrap(async (req, res) => {
  const ident = String((req.body || {}).ident || '').trim(); const digits = ident.replace(/\D/g, '').slice(-10);
  if (!ident) throw bad('Enter your mobile number or email.', 'ident');
  const u = (await q('SELECT * FROM users WHERE is_demo=0 AND (email=? OR (phone=? AND ?=1))', [ident.toLowerCase(), digits, isPhone(digits) ? 1 : 0])).rows[0];
  if (u) { try { await issueOtp('reset', u.id, { id: u.id }, u.phone); } catch (e) { if (e.status !== 429) throw e; } }
  res.json({ ok: true, demoOtp: otpHint() });
}));
app.post('/api/forgot/finish', limit('forgot2', 15, 15 * 60000), json, wrap(async (req, res) => {
  const b = req.body || {}; const ident = String(b.ident || '').trim(); const digits = ident.replace(/\D/g, '').slice(-10);
  if (!pwStrong(b.password)) throw bad('Use 8+ characters with upper-case, lower-case and a number.', 'password');
  const u = (await q('SELECT * FROM users WHERE is_demo=0 AND (email=? OR (phone=? AND ?=1))', [ident.toLowerCase(), digits, isPhone(digits) ? 1 : 0])).rows[0];
  if (!u) throw new HttpError(400, 'Incorrect OTP. Please try again.', 'otp');
  await consumeOtp('reset', u.id, b.otp);
  await q('UPDATE users SET pass_hash=? WHERE id=?', [await hashPw(b.password), u.id]);
  await q('DELETE FROM sessions WHERE user_id=?', [u.id]);          // sign out every device after a reset
  res.json({ ok: true });
}));

/* ----- demo accounts: each visitor gets a private, throw-away account (deleted after 24h) ----- */
app.post('/api/demo', limit('demo', 30, 60 * 60000), wrap(async (req, res) => {
  if (!DEMO_ENABLED) throw new HttpError(404, 'Demo is disabled.');
  const id = rid('UD'), tag = id.slice(2).toLowerCase();
  await q('INSERT INTO users(id,name,phone,email,pass_hash,is_demo,created_at) VALUES(?,?,?,?,?,1,?)',
    [id, 'Rahul Verma', '0000' + String(crypto.randomInt(0, 1e6)).padStart(6, '0'), `demo-${tag}@staynest.demo`, 'x:x', now()]);
  await startSession(res, id);
  const u = (await q('SELECT * FROM users WHERE id=?', [id])).rows[0];
  res.json({ user: publicUser(u), data: null });
}));

/* ----- owner data sync ----- */
app.put('/api/data', requireAuth, bigJson, wrap(async (req, res) => {
  const doc = (req.body || {}).data; const u = req.user;
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw bad('Invalid data.');
  // The server — not the browser — decides the verification status.
  let status = u.kyc_status;
  if (Number(u.is_demo)) status = ['draft', 'under_review', 'verified', 'rejected'].includes(doc.status) ? doc.status : status;
  else if (doc.status === 'under_review' && (status === 'draft' || status === 'rejected')) status = 'under_review';
  if (status !== u.kyc_status) await q('UPDATE users SET kyc_status=?, submitted_at=? WHERE id=?', [status, status === 'under_review' ? now() : u.submitted_at, u.id]);
  doc.status = status;
  const text = await putDoc(u.id, doc);
  // delete uploaded files that are no longer referenced (older than 10 min so in-flight uploads are safe)
  const old = (await q('SELECT id FROM files WHERE user_id=? AND created_at<?', [u.id, now() - 600000])).rows;
  for (const f of old) if (!text.includes(f.id)) await q('DELETE FROM files WHERE id=?', [f.id]);
  res.json({ ok: true, status });
}));

/* ----- file uploads (KYC documents, property photos) ----- */
const MAGIC = [['image/jpeg', [0xFF, 0xD8, 0xFF]], ['image/png', [0x89, 0x50, 0x4E, 0x47]], ['application/pdf', [0x25, 0x50, 0x44, 0x46]]];
const detectMime = b => { const m = MAGIC.find(([, sig]) => sig.every((x, i) => b[i] === x)); return m && m[0]; };
app.post('/api/files', requireAuth, express.raw({ type: () => true, limit: '6mb' }), wrap(async (req, res) => {
  const buf = req.body; if (!Buffer.isBuffer(buf) || !buf.length) throw bad('Empty file.');
  const mime = detectMime(buf); if (!mime) throw bad('Only JPG, PNG or PDF files are allowed.');
  const count = Number((await q('SELECT COUNT(*) c FROM files WHERE user_id=?', [req.user.id])).rows[0].c);
  if (count >= 80) throw new HttpError(429, 'Upload limit reached. Remove unused files and try again.');
  let name = 'file'; try { name = decodeURIComponent(req.get('x-file-name') || 'file'); } catch (e) { /* keep default */ }
  name = name.replace(/[^\w .()-]/g, '_').slice(0, 100);
  const id = rid('F');
  await q('INSERT INTO files(id,user_id,name,mime,size,data,created_at) VALUES(?,?,?,?,?,?,?)', [id, req.user.id, name, mime, buf.length, buf, now()]);
  res.json({ id, url: '/api/files/' + id, mime, size: buf.length });
}));
async function sendFile(res, id, userId) {
  const r = (await q(userId ? 'SELECT * FROM files WHERE id=? AND user_id=?' : 'SELECT * FROM files WHERE id=?', userId ? [id, userId] : [id])).rows[0];
  if (!r) throw new HttpError(404, 'File not found.');
  res.set({ 'Content-Type': r.mime, 'Cache-Control': 'private, max-age=3600', 'Content-Security-Policy': "sandbox; default-src 'none'; img-src 'self'", 'Content-Disposition': `inline; filename="${String(r.name).replace(/"/g, '')}"` });
  res.send(Buffer.from(r.data));
}
app.get('/api/files/:id', requireAuth, wrap((req, res) => sendFile(res, req.params.id, req.user.id)));

/* ----- demo-only approval shortcuts ----- */
app.post('/api/kyc/demo-approve', requireAuth, wrap(async (req, res) => {
  if (!AUTO_APPROVE) throw new HttpError(403, 'Approval is done by the StayNest team.');
  if (req.user.kyc_status !== 'under_review') throw new HttpError(409, 'Nothing to approve.');
  res.json({ data: await applyApproval(req.user.id) });
}));
app.post('/api/kyc/demo-reject', requireAuth, wrap(async (req, res) => {
  if (!AUTO_APPROVE) throw new HttpError(403, 'Not allowed.');
  if (req.user.kyc_status !== 'under_review') throw new HttpError(409, 'Nothing to reject.');
  res.json({ data: await applyRejection(req.user.id, 'The ID photo is blurry and the name does not clearly match the ownership document.') });
}));

/* ----- account deletion ----- */
app.delete('/api/account', requireAuth, wrap(async (req, res) => {
  await purgeUsers('id=?', [req.user.id]);
  await q('DELETE FROM otps WHERE key IN (?,?)', [req.user.id, req.user.phone]);
  res.clearCookie(COOKIE, { path: '/' }); res.json({ ok: true });
}));

/* ---------- admin API (Bearer ADMIN_TOKEN) ---------- */
const admin = (req, res, next) => {
  if (!ADMIN_TOKEN) return next(new HttpError(404, 'Not found.'));
  const t = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!safeEq(t, ADMIN_TOKEN)) return next(new HttpError(401, 'Invalid admin token.'));
  next();
};
app.get('/api/admin/applications', limit('admin', 120, 15 * 60000), admin, wrap(async (req, res) => {
  const st = ['under_review', 'verified', 'rejected', 'draft'].includes(req.query.status) ? req.query.status : 'under_review';
  const rows = (await q(`SELECT u.id,u.name,u.phone,u.email,u.kyc_status,u.submitted_at,o.json FROM users u LEFT JOIN owner_data o ON o.user_id=u.id WHERE u.is_demo=0 AND u.kyc_status=? ORDER BY u.submitted_at DESC LIMIT 100`, [st])).rows;
  res.json({ items: rows.map(r => { let d = {}; try { d = JSON.parse(r.json || '{}'); } catch (e) { /* ignore */ } return { id: r.id, name: r.name, phone: r.phone, email: r.email, status: r.kyc_status, submittedAt: r.submitted_at, property: (d.property || {}).name || '', city: (d.property || {}).city || '' }; }) });
}));
app.get('/api/admin/applications/:id', admin, wrap(async (req, res) => {
  const u = (await q('SELECT * FROM users WHERE id=? AND is_demo=0', [req.params.id])).rows[0]; if (!u) throw new HttpError(404, 'Not found.');
  res.json({ user: publicUser(u), status: u.kyc_status, data: await getDoc(u.id) });
}));
app.get('/api/admin/files/:id', admin, wrap((req, res) => sendFile(res, req.params.id, null)));
app.post('/api/admin/applications/:id/approve', admin, wrap(async (req, res) => {
  const u = (await q('SELECT * FROM users WHERE id=? AND is_demo=0', [req.params.id])).rows[0]; if (!u) throw new HttpError(404, 'Not found.');
  if (u.kyc_status !== 'under_review') throw new HttpError(409, 'Application is not awaiting review.');
  await applyApproval(u.id); res.json({ ok: true });
}));
app.post('/api/admin/applications/:id/reject', admin, json, wrap(async (req, res) => {
  const u = (await q('SELECT * FROM users WHERE id=? AND is_demo=0', [req.params.id])).rows[0]; if (!u) throw new HttpError(404, 'Not found.');
  if (u.kyc_status !== 'under_review') throw new HttpError(409, 'Application is not awaiting review.');
  await applyRejection(u.id, (req.body || {}).reason); res.json({ ok: true });
}));

/* ---------- static frontend ---------- */
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], setHeaders: (res, p) => { if (p.endsWith('sw.js') || p.endsWith('.html')) res.set('Cache-Control', 'no-cache'); } }));
app.use('/api', (req, res, next) => next(new HttpError(404, 'Not found.')));
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', 'index.html')));

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') err = new HttpError(413, 'That upload is too large.');
  if (err.type === 'entity.parse.failed') err = new HttpError(400, 'Invalid request.');
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong on our side. Please try again.' : err.message, field: err.field });
});

/* ---------- housekeeping ---------- */
async function purgeUsers(where, args) {   // explicit deletes: do not rely on FK cascades being enabled
  const sub = `(SELECT id FROM users WHERE ${where})`;
  await db.batch([
    { sql: `DELETE FROM files WHERE user_id IN ${sub}`, args }, { sql: `DELETE FROM owner_data WHERE user_id IN ${sub}`, args },
    { sql: `DELETE FROM sessions WHERE user_id IN ${sub}`, args }, { sql: `DELETE FROM users WHERE ${where}`, args },
  ], 'write');
}
async function cleanup() {
  try {
    await q('DELETE FROM sessions WHERE expires_at<?', [now()]);
    await q('DELETE FROM otps WHERE expires_at<?', [now()]);
    await purgeUsers('is_demo=1 AND created_at<?', [now() - 864e5]);
  } catch (e) { console.error('cleanup failed', e.message); }
}
init().then(async () => {
  await cleanup(); setInterval(cleanup, 3600000).unref();
  app.listen(PORT, () => console.log(`StayNest Partner on :${PORT} · db=${isRemote ? 'turso' : 'local file'} · otp=${OTP_MODE} · autoApprove=${AUTO_APPROVE}`));
}).catch(e => { console.error('Failed to start:', e); process.exit(1); });
