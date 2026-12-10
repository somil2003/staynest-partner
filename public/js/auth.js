'use strict';
/* ==========================================================================
   Auth: login, sign-up with OTP, forgot password
   ========================================================================== */
let otpCtx = null;

function authLayout(inner) {
  return `<div class="auth">
    <section class="auth-hero"><div class="hero-in">
      ${brand()}
      <h1>Fill every room.<br>Run it from your pocket.</h1>
      <p>Join thousands of property owners who list, verify and manage stays with StayNest Partner.</p>
      <ul class="hero-points">
        <li><span class="tick">${ic('check', 15)}</span>Onboard your property in about 10 minutes</li>
        <li><span class="tick">${ic('check', 15)}</span>Government-ID verified, trusted listings</li>
        <li><span class="tick">${ic('check', 15)}</span>Wallet top-ups and clear, fast payouts</li>
        <li><span class="tick">${ic('check', 15)}</span>Upcoming, ongoing, past &amp; cancelled bookings in one place</li>
      </ul>
      <div class="hero-img"><img src="${scene('front')}" alt="Illustration of a hotel front"></div>
    </div></section>
    <section class="auth-card-wrap"><div class="auth-card"><div class="m-brand">${brand()}</div>${inner}</div></section>
  </div>`;
}

VIEWS.login = () => authLayout(`
  <h2>Welcome back</h2><p class="lead">Log in to manage your property and bookings.</p>
  <form data-form="login" novalidate>
    ${field('Mobile number or email', 'ident', '', { ac: 'username', ph: '9876543210 or you@email.com' })}
    ${field('Password', 'password', '', { type: 'password', ac: 'current-password', pw: true })}
    <div class="row between" style="margin:-4px 0 18px"><span></span><button type="button" class="link" data-action="forgot">Forgot password?</button></div>
    <button class="btn primary block" type="submit">Log in</button>
  </form>
  ${CFG.demoEnabled ? '<div class="divider">or</div>' : ''}
  ${CFG.demoEnabled ? `<button class="btn ghost block" data-action="demo-login">${ic('shield', 18)} Try the demo account</button>` : ''}
  <p class="switch-link">New to StayNest? <a href="#/signup"><b>Register your property</b></a></p>`);

VIEWS.signup = () => authLayout(`
  <h2>Become a partner</h2><p class="lead">Create your owner account. Takes under a minute.</p>
  <form data-form="signup" novalidate>
    ${field('Full name', 'name', '', { ac: 'name' })}
    <div class="grid2">${field('Mobile number', 'phone', '', { mode: 'numeric', max: 10, ac: 'tel-national', ph: '10-digit number' })}${field('Email', 'email', '', { type: 'email', ac: 'email' })}</div>
    ${field('Create password', 'password', '', { type: 'password', ac: 'new-password', pw: true, hint: 'Min 8 characters with upper-case, lower-case and a number.' })}
    ${field('Confirm password', 'password2', '', { type: 'password', ac: 'new-password', pw: true })}
    <label class="check"><input type="checkbox" name="agree"><span>I agree to the <a href="#/signup" data-action="terms">Partner Terms</a> and <a href="#/signup" data-action="terms">Privacy Policy</a>.</span></label>
    <small class="err" data-err="agree" style="margin:-6px 0 10px"></small>
    <button class="btn primary block" type="submit">Continue</button>
  </form>
  <p class="switch-link">Already a partner? <a href="#/login"><b>Log in</b></a></p>`);

VIEWS.otp = () => {
  if (!otpCtx) { setTimeout(() => go('signup'), 0); return ''; }
  const p = otpCtx.phone;
  return authLayout(`
    <h2>Verify your mobile</h2><p class="lead">We sent a 6-digit code to +91 ${p.slice(0, 2)}••••••${p.slice(-2)}.</p>
    ${CFG.demoOtp ? `<div class="demo-box"><b>Demo mode:</b> use OTP <code>${CFG.demoOtp}</code>. Real SMS is used in production.</div>` : ''}
    <form data-form="otp" novalidate>
      <label class="field"><span class="lbl">Enter OTP</span><input class="otp-input" name="otp" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="••••••"><small class="err" data-err="otp"></small></label>
      <button class="btn primary block" type="submit">Verify &amp; create account</button>
    </form>
    <p class="switch-link"><button class="link" id="resend" data-action="resend-otp">Resend OTP</button> · <a href="#/signup">Change number</a></p>`);
};
AFTER.otp = () => {
  const btn = $('#resend'); if (!btn) return;
  const tick = () => {
    const left = Math.max(0, Math.ceil((otpCtx.sentAt + 30000 - Date.now()) / 1000));
    btn.disabled = left > 0; btn.textContent = left > 0 ? `Resend OTP in ${left}s` : 'Resend OTP';
    btn.style.opacity = left > 0 ? .5 : 1;
  };
  tick(); timers.push(setInterval(tick, 1000));
};

const pwStrong = p => p.length >= 8 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p);
const busy = (f, on) => { const b = f.querySelector('button[type="submit"]'); if (b) { b.disabled = on; } };
const serverErr = (f, e, fallbackField) => { if (e.field) showErrors(f, { [e.field]: e.message }); else if (fallbackField) showErrors(f, { [fallbackField]: e.message }); else toast(e.message, 'error'); };

FORMS.login = async f => {
  const fd = new FormData(f); const ident = val(fd, 'ident'), pw = fd.get('password') || ''; const errs = {};
  if (!ident) errs.ident = 'Enter your mobile number or email.';
  if (!pw) errs.password = 'Enter your password.';
  if (!showErrors(f, errs)) return;
  busy(f, true);
  try { const r = await api('POST', '/api/login', { ident, password: pw }); if (adopt(r)) save(); toast('Logged in. Welcome back!'); go('home'); }
  catch (e) { serverErr(f, e, 'password'); }
  finally { busy(f, false); }
};

FORMS.signup = async f => {
  const fd = new FormData(f); const name = val(fd, 'name'), phone = val(fd, 'phone').replace(/\D/g, ''), email = val(fd, 'email').toLowerCase(), pw = fd.get('password') || '', pw2 = fd.get('password2') || '';
  const errs = {};
  if (name.length < 3 || !/^[A-Za-z .'-]+$/.test(name)) errs.name = 'Enter your full name (letters only).';
  if (!isPhone(phone)) errs.phone = 'Enter a valid 10-digit mobile number.';
  if (!isEmail(email)) errs.email = 'Enter a valid email address.';
  if (!pwStrong(pw)) errs.password = 'Use 8+ characters with upper-case, lower-case and a number.';
  if (pw !== pw2) errs.password2 = 'Passwords do not match.';
  if (!fd.get('agree')) errs.agree = 'Please accept the terms to continue.';
  if (!showErrors(f, errs)) return;
  busy(f, true);
  try { await api('POST', '/api/signup/start', { name, phone, email, password: pw }); otpCtx = { phone, sentAt: Date.now() }; toast('OTP sent to your mobile number'); go('otp'); }
  catch (e) { serverErr(f, e); }
  finally { busy(f, false); }
};

FORMS.otp = async f => {
  const code = val(new FormData(f), 'otp');
  if (!/^\d{6}$/.test(code)) return showErrors(f, { otp: 'Enter the 6-digit OTP.' });
  busy(f, true);
  try {
    const r = await api('POST', '/api/signup/verify', { phone: otpCtx.phone, otp: code });
    otpCtx = null; adopt(r); save(); toast('Account created. Let’s set up your property.'); go('onboarding');
  } catch (e) {
    if (e.status === 410 || e.status === 429) { otpCtx = null; toast(e.message, 'error'); return go('signup'); }
    serverErr(f, e, 'otp');
  } finally { busy(f, false); }
};
ACTIONS['resend-otp'] = async () => {
  if (!otpCtx) return;
  try { await api('POST', '/api/signup/resend', { phone: otpCtx.phone }); otpCtx.sentAt = Date.now(); toast('A new OTP has been sent'); render(); }
  catch (e) { toast(e.message, 'error'); }
};

ACTIONS['toggle-pw'] = el => {
  const i = el.parentElement.querySelector('input'); const show = i.type === 'password';
  i.type = show ? 'text' : 'password'; el.textContent = show ? 'Hide' : 'Show';
};
ACTIONS.terms = (el, e) => { e.preventDefault(); openModal(`${modalHead('Partner terms (summary)')}<div class="stack" style="color:var(--ink-2);font-size:14px"><p>• You confirm you are the owner or an authorised manager of the property you list.</p><p>• All documents and ID proofs you upload must be genuine and belong to you.</p><p>• A platform fee of ${Math.round(CFG.platformFee * 100)}% applies to pay-at-hotel bookings and is deducted from your wallet at check-in.</p><p>• Prepaid bookings are settled to your bank account after check-out.</p><p>• We may suspend listings that fail verification or violate guest-safety rules.</p><p class="muted">Replace with your legal terms before launch.</p></div><div class="actions" style="margin-top:16px"><button class="btn primary" data-action="close-modal">Got it</button></div>`); };

ACTIONS['demo-login'] = async el => {
  if (el) el.disabled = true;
  try { await createDemo(); toast('Signed in to the demo account'); go('home'); }
  catch (e) { toast(e.message, 'error'); if (el) el.disabled = false; }
};
ACTIONS.logout = async () => {
  try { await flush(); await api('POST', '/api/logout'); } catch (e) { /* log out locally regardless */ }
  resetSession(); toast('You have been logged out'); go('login');
};

/* forgot password (2 stages inside a modal) */
let resetCtx = null;
ACTIONS.forgot = () => {
  openModal(`${modalHead('Reset password')}<form data-form="forgot1" novalidate><p class="muted" style="margin-bottom:14px">Enter your registered mobile number or email. We will send an OTP.</p>${field('Mobile number or email', 'ident', '')}<button class="btn primary block" type="submit">Send OTP</button></form>`);
};
FORMS.forgot1 = async f => {
  const ident = val(new FormData(f), 'ident');
  if (!ident) return showErrors(f, { ident: 'Enter your mobile number or email.' });
  busy(f, true);
  try {
    await api('POST', '/api/forgot/start', { ident }); resetCtx = { ident };
    openModal(`${modalHead('Set a new password')}${CFG.demoOtp ? `<div class="demo-box"><b>Demo mode:</b> OTP is <code>${CFG.demoOtp}</code></div>` : '<p class="muted" style="margin-bottom:14px">If an account exists, we have sent an OTP to the registered mobile number.</p>'}<form data-form="forgot2" novalidate>${field('OTP', 'otp', '', { mode: 'numeric', max: 6 })}${field('New password', 'password', '', { type: 'password', pw: true, hint: 'Min 8 characters with upper-case, lower-case and a number.' })}<button class="btn primary block" type="submit">Update password</button></form>`);
  } catch (e) { serverErr(f, e, 'ident'); busy(f, false); }
};
FORMS.forgot2 = async f => {
  const fd = new FormData(f), errs = {};
  if (!/^\d{6}$/.test(val(fd, 'otp'))) errs.otp = 'Enter the 6-digit OTP.';
  if (!pwStrong(fd.get('password') || '')) errs.password = 'Use 8+ characters with upper-case, lower-case and a number.';
  if (!showErrors(f, errs)) return;
  busy(f, true);
  try { await api('POST', '/api/forgot/finish', { ident: resetCtx.ident, otp: val(fd, 'otp'), password: fd.get('password') }); resetCtx = null; closeModal(); toast('Password updated. You can log in now.'); }
  catch (e) { serverErr(f, e); busy(f, false); }
};
