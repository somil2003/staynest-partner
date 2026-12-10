'use strict';
/* ==========================================================================
   Wallet: balance, recharge (UPI / Card / Net banking — simulated), transactions
   ========================================================================== */
const luhn = n => { let s = 0, alt = false; for (let i = n.length - 1; i >= 0; i--) { let x = +n[i]; if (alt) { x *= 2; if (x > 9) x -= 9; } s += x; alt = !alt; } return s % 10 === 0; };
const METHOD_LABEL = { upi: 'UPI', card: 'Card', netbanking: 'Net banking' };

VIEWS.wallet = () => {
  const d = od(); const f = UI.txFilter;
  const list = d.tx.filter(t => f === 'all' || t.type === f);
  const since = Date.now() - 30 * 864e5;
  const cr = d.tx.filter(t => t.type === 'credit' && t.ts > since).reduce((s, t) => s + t.amount, 0);
  const dr = d.tx.filter(t => t.type === 'debit' && t.ts > since).reduce((s, t) => s + t.amount, 0);
  return shell(`<div class="page-head"><div><h1>Wallet</h1><p>Keep a balance ready so check-ins never get blocked.</p></div></div>
    <div class="wallet-card"><small>Available balance</small><div class="bal">${inr(d.wallet.balance)}</div><button class="btn" data-action="add-money">${ic('plus', 18)} Add money</button></div>
    ${d.wallet.balance < 1000 ? `<div class="banner warn mt">${ic('wallet', 20)}<div><b>Low balance</b>Recharge to keep accepting pay-at-hotel check-ins.</div></div>` : ''}
    <div class="mini-stats"><div class="stat"><small>${ic('down', 16)} Added · 30 days</small><b style="color:var(--green)">${inr(cr)}</b></div><div class="stat"><small>${ic('up', 16)} Fees · 30 days</small><b>${inr(dr)}</b></div></div>
    <div class="card"><div class="row between" style="margin-bottom:6px"><h3>Transactions</h3></div>
      <div class="tabs" style="margin:10px 0 4px">${[['all', 'All'], ['credit', 'Money added'], ['debit', 'Fees & deductions']].map(([k, l]) => `<button class="tab ${f === k ? 'active' : ''}" data-action="txfilter" data-f="${k}">${l}</button>`).join('')}</div>
      ${list.length ? list.map(t => `<div class="tx"><span class="t-ic ${t.type}">${ic(t.type === 'credit' ? 'down' : 'up', 20)}</span><div class="t-body"><b>${esc(t.title)}</b><small>${fmtTs(t.ts)} · Ref ${esc(t.ref)}</small></div><span class="amt ${t.type}">${t.type === 'credit' ? '+' : '−'}${inr(t.amount)}</span></div>`).join('') : emptyState('wallet', 'No transactions yet', 'Recharge your wallet to get started.')}
    </div>
    <p class="muted" style="margin-top:14px;font-size:13px">A ${Math.round(CFG.platformFee * 100)}% platform fee on pay-at-hotel bookings is deducted when you check the guest in. Prepaid bookings are settled to your bank account.</p>`, 'wallet');
};
ACTIONS.txfilter = el => { UI.txFilter = el.dataset.f; render(); };

/* ---------- recharge ---------- */
function rechargeBody() {
  const m = UI.payMethod;
  const fields = {
    upi: field('UPI ID', 'upi', '', { ph: 'name@bank', ac: 'off' }),
    card: `${field('Card number', 'cardno', '', { mode: 'numeric', max: 19, ph: '4111 1111 1111 1111', ac: 'off' })}${field('Name on card', 'cardname', '')}<div class="grid2">${field('Expiry (MM/YY)', 'exp', '', { max: 5, ph: 'MM/YY', ac: 'off' })}${field('CVV', 'cvv', '', { type: 'password', mode: 'numeric', max: 3, ac: 'off' })}</div>`,
    netbanking: selectF('Choose your bank', 'bank', '', BANKS.filter(b => b !== 'Other')),
  }[m];
  return `<div class="chipset">${[1000, 2000, 5000, 10000].map(a => `<button type="button" class="${+UI.amount === a ? 'on' : ''}" data-action="chip-amount" data-a="${a}">${inr(a)}</button>`).join('')}</div>
    ${field('Amount (₹)', 'amount', UI.amount, { type: 'number', mode: 'numeric', raw: `min="${CFG.minRecharge}" max="${CFG.maxRecharge}" id="amt"`, hint: `Min ${inr(CFG.minRecharge)} · Max ${inr(CFG.maxRecharge)}` })}
    <div class="methods">${['upi', 'card', 'netbanking'].map(k => `<button type="button" class="${m === k ? 'on' : ''}" data-action="pay-method" data-m="${k}">${ic(k === 'card' ? 'card' : k === 'upi' ? 'phone' : 'building', 20)}${METHOD_LABEL[k]}</button>`).join('')}</div>
    ${fields}`;
}
ACTIONS['add-money'] = () => {
  UI.payMethod = 'upi';
  openModal(`${modalHead('Add money to wallet')}
    <div class="demo-box"><b>Demo mode:</b> no real payment is made and no card details are stored. Use any valid-looking details (test card <code>4111 1111 1111 1111</code>).</div>
    <form data-form="recharge" novalidate><div id="rbody">${rechargeBody()}</div><button class="btn primary block" type="submit">Proceed to pay</button></form>`);
};
const keepAmount = () => { const a = $('#amt'); if (a) UI.amount = a.value; };
ACTIONS['chip-amount'] = el => { UI.amount = +el.dataset.a; $('#rbody').innerHTML = rechargeBody(); };
ACTIONS['pay-method'] = el => { keepAmount(); UI.payMethod = el.dataset.m; $('#rbody').innerHTML = rechargeBody(); };

FORMS.recharge = f => {
  const fd = new FormData(f), e = {}; const amount = Math.round(+val(fd, 'amount')); const m = UI.payMethod;
  if (!(amount >= CFG.minRecharge)) e.amount = `Minimum recharge is ${inr(CFG.minRecharge)}.`;
  else if (amount > CFG.maxRecharge) e.amount = `Maximum recharge is ${inr(CFG.maxRecharge)} at a time.`;
  if (m === 'upi' && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(val(fd, 'upi'))) e.upi = 'Enter a valid UPI ID, e.g. name@bank.';
  if (m === 'card') {
    const no = val(fd, 'cardno').replace(/\s/g, ''), exp = val(fd, 'exp').match(/^(\d{2})\/(\d{2})$/);
    if (!/^\d{13,19}$/.test(no) || !luhn(no)) e.cardno = 'Enter a valid card number.';
    if (val(fd, 'cardname').length < 3) e.cardname = 'Enter the name on the card.';
    const now = new Date(), ey = exp ? 2000 + +exp[2] : 0, em = exp ? +exp[1] : 0;
    if (!exp || em < 1 || em > 12 || ey < now.getFullYear() || (ey === now.getFullYear() && em < now.getMonth() + 1)) e.exp = 'Enter a valid, future expiry.';
    if (!/^\d{3}$/.test(val(fd, 'cvv'))) e.cvv = 'Enter the 3-digit CVV.';
  }
  if (m === 'netbanking' && !val(fd, 'bank')) e.bank = 'Select your bank.';
  if (!showErrors(f, e)) return;
  UI.amount = amount;
  openModal(`<div class="center" style="padding:20px 0"><div class="spinner"></div><h3 style="margin-top:12px">Processing payment…</h3><p class="muted">Please don’t close this window.</p></div>`);
  setTimeout(() => {
    const d = od(); if (!d) return; const ref = uid('TXN');
    credit(d, amount, `Wallet recharge · ${METHOD_LABEL[m]}`, ref);
    note(d, 'Wallet recharged', `${inr(amount)} added via ${METHOD_LABEL[m]}.`); save();
    openModal(`<div class="center"><div class="success-ic">${ic('check', 34)}</div><h3 style="margin-bottom:4px">Payment successful</h3><p class="muted" style="margin-bottom:16px">${inr(amount)} has been added to your wallet.</p></div>
      <dl class="kv"><dt>Amount</dt><dd>${inr(amount)}</dd><dt>Method</dt><dd>${METHOD_LABEL[m]}</dd><dt>Reference</dt><dd>${ref}</dd><dt>New balance</dt><dd>${inr(d.wallet.balance)}</dd><dt>Time</dt><dd>${fmtTs(Date.now())}</dd></dl>
      <div class="actions"><button class="btn primary" data-action="close-modal">Done</button></div>`);
    render();
  }, 1400);
};
