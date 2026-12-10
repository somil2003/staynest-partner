# StayNest Partner — Express + Turso + Render

Property-owner app: sign-up with OTP, KYC & property registration, wallet recharge, bookings
(upcoming / ongoing / past / cancelled), plus an admin console to approve applications.

```
server.js     Express API + static hosting   |  db.js    Turso/libSQL connection + schema (auto-created)
sms.js        OTP delivery hook               |  public/  the web app  (public/admin.html = admin console)
render.yaml   Render blueprint                |  .env.example
```

## Deploy in ~10 minutes

### 1) Create the Turso database
Install the CLI (https://docs.turso.tech/cli/installation), then:
```bash
turso auth signup            # or: turso auth login
turso db create staynest
turso db show staynest --url          # → libsql://staynest-<you>.turso.io   (TURSO_DATABASE_URL)
turso db tokens create staynest       # → long token                         (TURSO_AUTH_TOKEN)
```
(You can do the same in the Turso web dashboard.) Tables are created automatically on first start.

### 2) Push this folder to GitHub
```bash
git init && git add . && git commit -m "StayNest Partner"
git branch -M main && git remote add origin https://github.com/<you>/staynest-partner.git && git push -u origin main
```

### 3) Deploy on Render
1. Render dashboard → **New + → Blueprint** → choose the repo. Render reads `render.yaml`.
2. When prompted, paste `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
3. Deploy. Open `https://<your-service>.onrender.com/api/health` — it should show `{"ok":true,"db":"turso"}`.

(Manual alternative: New + → Web Service → Build `npm ci` → Start `node server.js` → add the env vars from `.env.example`.)

Render's free plan sleeps after inactivity, so the first visit can take ~30–60 s to wake. Open the link a minute before a client meeting.

### 4) Use it
- **App:** `https://<service>.onrender.com` — press *Try the demo account* (each visitor gets a private throw-away account, deleted after 24 h), or register a real one (OTP `123456` in demo mode).
- **Admin console:** `/admin` — sign in with `ADMIN_TOKEN` (Render → service → Environment). Review ID and documents, approve or reject.
- In demo mode (`AUTO_APPROVE=true`) new registrations approve themselves after ~15 s so clients can see the full app.

## Go live checklist (before real owners)
| Setting | Demo | Production |
|---|---|---|
| `OTP_MODE` | `demo` (fixed 123456, shown on screen) | `sms` after implementing `sendSms()` in `sms.js` (MSG91/Twilio/…); `log` for staging |
| `AUTO_APPROVE` | `true` | `false` — approvals only from `/admin` |
| `DEMO_ENABLED` | `true` | `false` |

**Not production-ready yet — do these before handling real money or large volumes:**
1. **Wallet & payments are still computed in the browser.** The wallet balance, transactions and booking records live in each owner's saved document, so a technical user could edit their own balance. Move them to server-side tables and take top-ups through a gateway (Razorpay / Cashfree) with webhook verification. Recharges in this build are simulated.
2. **Bookings** here are sample/walk-in data; real bookings need your guest-side channel writing to the server.
3. **KYC is manual review** (admin sees the ID, selfie and documents). For scale, add an eKYC/PAN/bank-verification provider.
4. Add a privacy policy / consent text, and a data-retention plan (uploaded IDs are sensitive personal data; India's DPDP Act applies).
5. Uploaded files are stored in Turso (size-limited to 5 MB each). For heavy use, move them to object storage (S3/R2).
6. Rate limiting is per server instance (fine on one Render instance).

## Run locally
```bash
npm install
npm start            # http://localhost:3000  — uses ./data/local.db when TURSO_* is unset
```
Security notes: passwords are scrypt-hashed; sessions are random tokens stored hashed in the DB (HttpOnly, SameSite, Secure in production); verification status can only be changed by the server/admin; uploaded files are only readable by their owner and admins; CSRF header + CSP are enforced.
