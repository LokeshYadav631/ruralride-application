# RuralRide v2 — setup guide for the new features

What changed: **real email OTP login (Supabase, free)**, **Google Maps** (with an automatic free fallback), a colourful new UI, and new features for passengers, riders and the admin.
Your data is kept: the first start upgrades your existing `data/ruralride.db` automatically (users, vehicles, trips, orders stay as they are).

---

## 1. Real OTP login with Supabase (free)

**Why email and not SMS?** Supabase can send *email* codes on its free plan. *SMS* codes need a paid SMS provider (Twilio, MSG91 …), and in India also DLT registration. So v2 logs people in with an **email code**. That also meets your rule "at least one of phone/email verified". Phone login still exists for later (MSG91) and users can add + verify a phone from **Profile**.

Supabase is used only to send/check the code. Your rides, fares and users stay in your own database.

### Steps
1. Go to supabase.com → **New project** (free plan). Wait until it is ready.
2. **Project Settings → API**: copy the **Project URL** and the **anon / public key** into `.env`:
   ```
   SUPABASE_URL=https://xxxx.supabase.co
   SUPABASE_ANON_KEY=eyJ...
   ```
   (Never put the `service_role` key anywhere in this project — it is not needed.)
3. **Authentication → Providers → Email**: keep it enabled.
4. **Authentication → Email Templates**: edit **both** *Confirm signup* (new users) and *Magic Link* (returning users). Replace the link in the body with the code, e.g.:
   ```
   <h2>RuralRide login code</h2><p>Your code is <b>{{ .Token }}</b></p><p>It expires soon. Do not share it.</p>
   ```
   If you skip this, people receive a link instead of a code and login will not work.
5. **Important – sending limit.** Supabase's built-in sender is for testing only: about **2 emails per hour for the whole project**. For real use set your own SMTP (free on every plan): **Authentication → SMTP Settings → Enable custom SMTP**. Easy free options: Brevo (about 300 emails/day), Gmail with an *app password* (about 500/day), Resend. Use the host/port/user/password they give you.
6. Set `DEV_OTP=0` (or leave `NODE_ENV=production`) so codes are never shown on screen, then restart: `npm start`.

Test: open the app → Email → enter your email → you should receive the 6-digit code.

**Without Supabase keys** the app still works in development: the code is printed in the server console and shown on screen (yellow "DEV" box). In production without Supabase, email login returns "not configured" instead of pretending to send mail.

**Admin login:** put your email in `ADMIN_EMAILS` and set `ADMIN_PASSWORD`; open `/admin` → email → code **and** password.
**Existing phone accounts:** log in with phone as before, then add and verify an email under *Profile* (next time you can use either).

---

## 2. Google Maps

The app uses Google for: the map, place search (Places), road routes (Routes, with two-wheeler mode) and live tracking markers. **If no key is set, or Google rejects it, it automatically uses OpenStreetMap + OSRM + Nominatim (free)**, so nothing breaks.

**Cost (checked against Google's docs):** since March 2025 there is free monthly usage per product (for example 10,000 map loads), but **Google requires a billing account with a payment method even if you stay inside the free usage**. There is no billing-free tier. For a small pilot you will normally pay nothing, but set a budget alert.

### Steps
1. console.cloud.google.com → new project → **Billing**: link a billing account.
2. **APIs & Services → Library**: enable **Maps JavaScript API**, **Places API (New)** and **Routes API**.
3. **Credentials → Create credentials → API key**. Then **restrict it**:
   - Application restriction: *Websites (HTTP referrers)* → your domain (and `http://localhost:3000/*` for testing)
   - API restriction: the three APIs above
4. (Optional) **Map Management → Create map ID** for styled maps; put it in `GOOGLE_MAP_ID`.
5. Put in `.env`: `GOOGLE_MAPS_API_KEY=...` and restart. A map key is public by design — the referrer restriction is what protects it.
6. **Cloud Billing → Budgets & alerts**: create a small budget (e.g. ₹500) with e-mail alerts.

Free extra that needs no key: every booking/trip has a **"Navigate in Google Maps"** button that opens turn-by-turn directions in the Google Maps app (two-wheeler mode).

---

## 3. What is new

**Passengers:** colourful home with live stats and 7-day chart, bottom navigation, Google place search, saved places (Home/Work), swap from/to, route preview map, promo codes, order progress timeline, live tracking with ETA and pulsing rider marker, WhatsApp/Share link of the live trip, printable receipts, dark mode, confetti 🎉.
**Riders:** route preview with distance, time and earning estimate before posting a trip, earnings chart, one-tap navigation, same live/GPS tools.
**Admin:** KPI cards, bookings/revenue/signups charts, live operations map (live trips + SOS), top riders and routes, user search, promo-code manager, CSV export (users, trips, orders, payments), verified-contact columns.
**Security:** email OTP is rate-limited, email login uses a short-lived ticket for first-time sign-up, profile can no longer change the email without verifying it, CSV exports block spreadsheet-formula injection, stricter CSP for Google/OSM only.

Promo codes: Admin → *Promo codes*. One use per passenger; the platform funds the discount, riders still receive their full fare (admin "Platform revenue" can therefore go negative while a campaign runs).

---

## 4. Run and test
```bash
npm test                  # 16 automated tests (auth, Supabase mock, promos, analytics, migration …)
node src/seed.js          # optional demo riders with trips
npm start                 # http://localhost:3000   admin: /admin
```
Copy `.env.example` to `.env` and fill it in. **Do not zip or share `.env`** (it holds your admin password), and you can delete the stray `venv/` folder — a Node project does not need it.

## 5. Honest limits
- Automated tests cover the server (including a fake Supabase server). The screens were exercised in headless Chromium with stand-in map libraries, **not** against live Supabase or live Google in my environment. Please do the two 5-minute checks above (email code arrives; map loads) on your machine.
- Google changes its Maps JavaScript API often (the Places search widget event name already differs between versions; the app listens to both). If Google ever fails, users silently get the free map.
- Supabase free projects pause after about a week of inactivity; open the dashboard to resume.
- Phone SMS OTP still needs MSG91 + DLT (not free). Payments still run in mock mode until you add Razorpay keys. KYC is still manual admin review. The earlier "Honest limits" in README (legal, PostgreSQL before scaling, push notifications) still apply.
