# Voucht — The Trust Layer for Freelancers

> **Build a verified Trust Score that proves your reliability. Get vouched. Get hired.**

Clients don't hire the best freelancer — they hire the one they **TRUST** most. Voucht gives freelancers a Trust Score (0–100) calculated by the database from milestones the client confirmed themselves.

---

## 🌟 Key Features

1. **🏆 Trust Score (0–100)**
   - One implementation: `recalculate_trust_score()` in `supabase/migrations/0001_harden_rls_and_trust_score.sql`. The app reads the stored number and never computes one.
   - Weights: completed projects (40%), on-time client-confirmed deliveries (25%), no cancelled work (20%), track record volume (15%).
   - Tiers: *Not yet verified* (no confirmed delivery), *Building* (1+ confirmed delivery), *Reliable* (60+ with 2 completed), *Highly reliable* (80+ with 3 completed).
   - A brand-new account has no score at all — it is shown as "No verified work history yet.", never as a made-up number.

2. **🌐 Public Proof Page (`/profile/[username]`)**
   - Clean, shareable public ledger displaying verified deliveries with masked client privacy (`S***a J.`), milestone timestamps, and live reputation gauge.
   - ISR-cached (`revalidate: 3600`) for high-speed edge delivery.

3. **📄 AI contract drafts**
   - Generate a first-draft freelance agreement with milestone breakdown, delivery terms and payment terms using Gemini. Output is a starting point for review, not legal advice and not a self-enforcing document.

4. **✅ Client verification workflow**
   - The freelancer sends a verification request from a delivery; the client gets a single-use link (`/verify/[token]`) by email.
   - `record_verification()` runs as `SECURITY DEFINER`: it locks the delivery, writes the milestone and project state, recalculates the Trust Score and appends the activity log in one transaction.

5. **🏅 Embeddable Trust Badge (`/api/badge/[username]`)**
   - Dynamic SVG showing the stored Trust Score, or an "awaiting first verification" state for accounts with no history.
   - Embeddable with `<img>` anywhere (GitHub, portfolio, email signature). `<iframe>` works too; the badge route sets `frame-ancestors *`.

6. **💳 Multi-Rail Subscriptions**
   - **CREEM**: Merchant of Record for global credit & debit card recurring billing.
   - **NOWPayments**: Direct cryptocurrency payments (BTC, ETH, USDT, SOL) with automated 30-day lifecycle management.
   - Tiered plans: Free, Pro ($10/mo), and Elite ($29/mo).

7. **⏰ Consolidated Cron Engine (`/api/cron/check-milestones`)**
   - Single daily cron scheduled for 8:00 AM UTC (`0 8 * * *`) via `vercel.json` (Hobby plan compliant).
   - Automatically handles 48-hour milestone due reminders, overdue milestone transitions, and crypto subscription renewal notices.

---

## 🛠 Tech Stack

- **Framework**: [Next.js 14](https://nextjs.org/) (App Router, Server Actions, Route Handlers)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/) & [shadcn/ui](https://ui.shadcn.com/)
- **Animation**: [Motion / Framer Motion](https://motion.dev/)
- **Database & Auth**: [Supabase](https://supabase.com/) (PostgreSQL with RLS, pg_cron, auth sessions)
- **AI Intelligence**: [@google/genai](https://www.npmjs.com/package/@google/genai) (Gemini models)
- **Transactional Email**: [Resend](https://resend.com/)
- **Payments**: [CREEM](https://creem.io/) (Cards) & [NOWPayments](https://nowpayments.io/) (Crypto)

---

## 🚀 Getting Started

### 1. Prerequisites

- Node.js 18+
- Supabase project (or run in simulated local mode)

### 2. Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Configure your credentials:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-web-client-id
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# App & Domain
NEXT_PUBLIC_APP_URL=https://voucht.tech

# AI & Email — both optional; the features report themselves unavailable
# rather than inventing output when the key is missing.
GEMINI_API_KEY=your-gemini-key
OPENROUTER_API_KEY=
RESEND_API_KEY=re_your_resend_api_key

# Payment providers
# Card checkout is per plan: CREEM_PRODUCT_ID_PRO enables Pro only, and Elite
# needs its own id. A missing id shows "Card checkout unavailable" in the UI
# instead of a checkout that cannot be paid.
CREEM_API_KEY=your_creem_api_key
CREEM_PRODUCT_ID_PRO=prod_...
CREEM_PRODUCT_ID_ELITE=prod_...
CREEM_WEBHOOK_SECRET=your_creem_webhook_secret
CREEM_TEST_MODE=false
CREEM_API_BASE=
NOWPAYMENTS_API_KEY=your_nowpayments_api_key
NOWPAYMENTS_IPN_SECRET=your_nowpayments_ipn_secret
NOWPAYMENTS_SANDBOX=true

# Cron Security
CRON_SECRET=your_secret_cron_token

# Proof page visit analytics (rotates the daily viewer hash)
PROFILE_VIEW_HASH_SECRET=generate_a_random_string
```

### 3. Database setup

Apply in order in the Supabase SQL editor (or `supabase db push`):

1. `supabase/schema.sql` — base tables, indexes, first-pass RLS policies and the
   `handle_new_user()` trigger.
2. `supabase/migrations/0001_harden_rls_and_trust_score.sql` — idempotent
   hardening pass: column renames, owner-only RLS on the private tables, the
   `public_profiles` / `public_deliveries` projections used by public pages,
   `mask_client_name()`, `recalculate_trust_score()` and its triggers, and the
   `get_verification_request()` / `record_verification()` RPCs.

Both files are safe to re-run. Then run `supabase/verify.sql` as a third,
read-only query: it lists the tables, views, policies, functions, triggers and
grants that must exist, each with its expected result, so a silently rolled-back
batch is visible instead of surfacing later as a broken dashboard.

Regenerate `src/lib/types.ts` afterwards:

```bash
npx supabase gen types typescript --linked > src/lib/types.gen.ts
```

The hand-maintained `src/lib/types.ts` mirrors the schema; keep the two in step
when a migration adds a column.

### 4. Supabase Auth configuration

Everything here is dashboard state, not code — the app cannot supply it.

**Pick one canonical host first, and use it everywhere.** `https://voucht.tech`
currently answers with a `308` to `https://www.voucht.tech`, so the app really
runs on **www**. That matters because the site hands Supabase a redirect URL
built from `window.location.origin` (i.e. `https://www.voucht.tech/callback`):
if the Site URL or the allowlist names the apex instead, Supabase does not
reject the request loudly — it falls back to the Site URL, and the browser
arrives on a page that ignores the `code`, which reads as "the login screen
just bounced me back".

Authentication → URL Configuration:

```
Site URL:      https://www.voucht.tech
Redirect URLs: http://localhost:3000/callback
               https://www.voucht.tech/callback
```

Both entries are **bare paths with no query string, on purpose.** Supabase
matches redirect URLs against the allowlist and silently discards one it does
not recognise; an added `?next=…` is the usual reason a URL that looks correct
in the address bar is not the one that gets used. The intended post-sign-in
destination now travels in a short-lived `voucht_return_to` cookie instead.

`/callback` is the only route that exchanges an OAuth or email-confirmation
code for a session, so a missing entry makes sign-in bounce back without an
obvious cause.

**Google sign-in (direct ID-token flow)** — the login and signup
screens use Google Identity Services in the browser and pass the returned ID
token to Supabase Auth with a per-attempt SHA-256 nonce. This avoids redirecting
the browser through the Supabase hostname for the Google consent step.

- In Google Cloud, use a **Web application** OAuth client ID. Add
  `https://www.voucht.tech` under **Authorized JavaScript origins** (and
  `http://localhost:3000` for local development).
- Set `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in Vercel Preview and Production to that
  Web client ID. It is a public client identifier, not a client secret.
- Keep the Google client secret configured in Supabase Auth → Providers →
  Google, and keep the existing Supabase callback URI
  `https://<project-ref>.supabase.co/auth/v1/callback` on the OAuth client.
  The old redirect-based flow remains as a fallback when the public client ID
  is not configured.
- In Google Auth Platform → Branding, set the app name to **Voucht**, support
  email, logo, home page, privacy policy, and terms. Complete Google's
  verification/publishing requirements before opening sign-in to the public.
- Keep `voucht.tech` and `<project-ref>.supabase.co` in Authorized domains
  while the Supabase OAuth client redirect URI still uses that host. Do not
  delete the Supabase domain.

The direct ID-token flow still uses Supabase Auth to create and manage sessions;
it does not bypass Supabase authentication or change the database.

**Emails from your own domain** — two separate senders, and both need the same
DNS-verified domain:

1. **Resend → Domains → Add Domain**: verify `voucht.tech` (a TXT record proves
   ownership, two CNAME records are DKIM). Then merge Resend's SPF `include:`
   into the **existing** `v=spf1 …` TXT record instead of adding a second one —
   a domain may publish only one SPF record, and two records make receivers
   reject both. Incoming mail is untouched: MX records still point at Titan, so
   replies land in the normal mailbox.
2. **Account confirmations** come from Supabase Auth, not from this codebase.
   Authentication → SMTP Settings: enable it and enter Resend (host
   `smtp.resend.com`, port `465`, user `resend`, password = the Resend API key),
   with Sender email `Voucht <support@voucht.tech>`. Until SMTP is enabled
   Supabase sends through its own `noreply@mail.app.supabase.io`, which is why
   confirmations do not look like they came from Voucht.
3. **Everything else** (client verification links, milestone reminders, billing)
   is sent by `src/lib/email.ts` through Resend. Its sender addresses default to
   `SUPPORT_EMAIL` and can be overridden per flow with `EMAIL_FROM_VERIFICATION`,
   `EMAIL_FROM_REMINDERS` and `EMAIL_FROM_BILLING`; the address shown across the
   site is `NEXT_PUBLIC_SUPPORT_EMAIL`. All three must be on the domain verified
   in step 1 — Resend rejects mail from any other domain.

**Require confirmation** — Authentication → Providers → Email: "Confirm email"
ON. `signUp` then returns no session and the signup screen shows the
check-your-inbox step; password sign-in stays blocked with "Email not confirmed"
until the link is opened, and the login screen offers a resend.

**When a provider sign-in fails**, Supabase redirects to the Site URL with
`?error_code=…&error_description=…`. The app reads those on arrival and shows a
dismissible banner, so note the code before dismissing it — `bad_oauth_state`
means a used-up or expired attempt (retry from `/login`), while
`provider_callback_failed` means the Supabase and Google redirect URIs disagree.

### 5. Enable payments

Both providers are off until their variables exist in **Vercel → the project →
Settings → Environment Variables → Production** (then redeploy). The app never
fakes a successful payment: `/api/checkout/status` reports what is actually
wired up, and the upgrade dialog disables the matching button.

Check what a deployment currently sees:

```bash
curl -s https://www.voucht.tech/api/checkout/status
# {"creem":{"pro":false,"elite":false},"nowpayments":false,"nowpayments_currency":null}
```

**Cards — CREEM.** Needs three values, and checkout is enabled **per plan**:

Each product must be priced as a **Subscription / every month**, not a single
payment. A one-time product charges once and then never sends
`subscription.paid`, so access ends after the first period with no renewal and
no cancel; the billing screen would still have called that date a renewal.

| Variable | Where it comes from |
| --- | --- |
| `CREEM_API_KEY` | CREEM dashboard → Developers. CREEM picks test or live by **host**, not by the key, so use `CREEM_TEST_MODE=true` (or `CREEM_API_BASE`) for the sandbox. |
| `CREEM_PRODUCT_ID_PRO` | the Pro product's id, `prod_…` |
| `CREEM_PRODUCT_ID_ELITE` | the Elite product's id — a second product, not the same one |
| `CREEM_WEBHOOK_SECRET` | the signing secret of the webhook below |

Create the webhook in CREEM pointing at
`https://www.voucht.tech/api/webhooks/creem` and subscribe it to
`checkout.completed`, `subscription.active`, `subscription.paid`,
`subscription.canceled`, `subscription.expired`, `subscription.unpaid` and
`subscription.past_due`. Only that signed webhook activates a
plan — the success redirect carries a signature that proves where the visitor
came from, and nothing more.

**Crypto — NOWPayments.** Needs `NOWPAYMENTS_API_KEY` **and**
`NOWPAYMENTS_IPN_SECRET`; with either missing the method reports itself
unavailable. Set the IPN/Webhook URL in NOWPayments to
`https://www.voucht.tech/api/webhooks/nowpayments`. Leave
`NOWPAYMENTS_SANDBOX` unset or `false` in production: setting it to `true`
sends a live API key to the sandbox host, which rejects it, and that mismatch
was previously indistinguishable from any other failure.

**`NOWPAYMENTS_PAY_CURRENCY` is optional and it locks the page.** With it unset,
NOWPayments opens the hosted page defaulting to BTC, and a $10 plan converts to
an amount below their BTC minimum — the provider then renders *"Crypto amount
… is less than minimal"* on their own page, after our invoice call returned
HTTP 200, so nothing appears in the app's logs. Setting the variable sends
`pay_currency` on the invoice and fixes the page to that one asset, which is why
the upgrade dialog names the coin before the click. Two traps: the code has to
be one **enabled on your account** (the bare `usdt` is not — NOWPayments
suffixes codes by network, and their API rejects an unknown asset with
`Currency X is currently unavailable`), and it has to be a coin whose minimum
$10 clears and whose fees are small enough not to eat the payment. Read the
account's own list rather than guessing:

```bash
NOWPAYMENTS_API_KEY="paste-your-key" node -e '
  fetch("https://api.nowpayments.io/v1/full-currencies",{headers:{"x-api-key":process.env.NOWPAYMENTS_API_KEY}})
    .then(r=>r.json()).then(j=>{
      const c=j.currencies.filter(x=>x.enable&&x.available_for_payment);
      console.log(c.length,"payable:",c.map(x=>x.code).join(", "));
      console.log("tethers:",c.filter(x=>/usdt|tether/i.test(x.code+x.name)).map(x=>x.code+"("+x.network+")").join(", "));
    });'
```

There is no endpoint that returns a coin's minimum (`/v1/limit/…` is 404 and
`/v1/min-amount` rejects a `currency_pair` param), so confirm the chosen asset
by opening one test invoice and checking the page renders without the error.

**`APP_URL` / `NEXT_PUBLIC_APP_URL` must be `https://www.voucht.tech`, not the
apex.** These values build the `ipn_callback_url` and the success/cancel URLs.
`voucht.tech` answers with a `308` to `www.voucht.tech`, payment providers do
not follow a redirect on a `POST`, and the invoice is then paid on their side
while this app never hears about it.

A provider error now names the part that failed — `CREEM rejected the API key
for its live environment (HTTP 401)` versus `NOWPayments refused the payment
request (HTTP 400)` — instead of the generic "could not create the invoice".
The provider's raw response body stays in the Vercel function logs.

### 6. Run Development Server

```bash
npm install
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000).

---

## 🔒 Security & Privacy

- **API Route Protection**: In-memory rate limiting (max 5 requests/min/IP) on verification routes.
- **Webhook Integrity**: Cryptographic HMAC-SHA256 signature verification for CREEM and HMAC-SHA512 for NOWPayments IPN.
- **Client Identity Masking**: Automatically shields client personal details on public proof pages.
- **Security Headers**: Explicit Content Security Policy with `frame-ancestors *` reserved exclusively for public badges.
