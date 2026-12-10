# RuralRide — rural ride-sharing & parcel delivery (Alwar pilot)

Bike-first, cost-sharing rides and parcels along a rider's planned route. Hindi + English, large buttons, low data.
Passengers/senders search trips, riders accept, everyone is tracked live, OTPs confirm pickup/delivery,
and a configurable **1–2 % platform fee is charged to each side**.

## Run it (Node 22.5+, zero npm dependencies)
```bash
npm test                 # 5 end-to-end API tests
node src/seed.js         # optional: demo verified riders 9000000001-3 with trips
npm start                # http://localhost:3000   (app: /   admin: /admin)
```
Dev mode prints OTPs on screen (`DEV_OTP`). Open the app on a phone via your PC's LAN IP, or deploy (below) for HTTPS —
phones only allow GPS and "Install app" on HTTPS.

**Admin (hidden, not linked from the app):** set `ADMIN_PHONES` and `ADMIN_PASSWORD`, open `/admin`, log in with OTP + password.

## What is built
| Area | Implementation |
|---|---|
| Auth | Mobile OTP (HMAC-hashed, 5-min expiry, 5 attempts, rate-limited), JWT, admin needs OTP + password, blocked users locked out |
| Roles | Passenger (also sends parcels), Rider, Admin. Riders need KYC **and** a verified vehicle before posting trips |
| Trips | Route polyline (OSRM), seats + parcel kg, contribution/km (admin-capped), status scheduled→started→ongoing→completed/cancelled |
| Matching | Direction-aware route overlap: pickup and drop must be within `match_radius_km` of the route and in travel order; fare = distance along route × rate |
| Live GPS | Rider posts location; passengers get it by push stream (SSE). Only accepted passengers can see it. Geofence: auto start near source, "rider arrived" at pickup, "destination reached" |
| Parcels | Same trip pipeline: weight, type, photo, receiver; **pickup OTP** (sender→rider) and **delivery OTP** (SMS to receiver) |
| Money | Fees fixed at booking, integer paise. Online (Razorpay/UPI) or cash. Refunds, late-cancel penalty, rider earnings, cash dues |
| Privacy | Parties see only name, rating and vehicle number; no phone numbers; in-app chat; emergency contact + share-trip link are consent-based |
| Safety | SOS (alerts admins + SMS to emergency contact with map link), disputes with refunds, block users/vehicles |
| Admin | Dashboard + live trips, KYC/vehicle approval, users, trips, orders, payments log, SOS, disputes, fee settings, audit log, broadcast |
| Security | Parameterised SQL, input validation, security headers/CSP, body limit, per-IP rate limits, timing-safe compares, audit trail |
| Deploy | Dockerfile, docker-compose + Caddy (auto-HTTPS), healthcheck, env template |

## Deploy (any small VPS, e.g. Mumbai region)
```bash
cp .env.example .env     # fill secrets:  openssl rand -hex 32  for JWT_SECRET / OTP_SECRET
# put your domain in deploy/Caddyfile, point DNS at the server
docker compose up -d
```
Back up the `ruralride-data` volume (SQLite file) daily.

## Honest limits — read before a real pilot
- **Not verified live:** MSG91 SMS and Razorpay integrations are written to their public APIs but need your accounts (DLT-approved SMS templates, Razorpay keys + webhook `/api/webhooks/razorpay`). Run with `SMS_PROVIDER=console` / `PAYMENT_PROVIDER=mock` until then.
- **KYC is manual review** by admin (photo + last 4 digits). It is not a government-API check (DigiLocker/Aadhaar e-KYC needs a licensed provider). Handle ID photos under the DPDP Act.
- **Mobile app = installable PWA** (works from a link, add-to-home-screen, offline shell, background GPS only while the app is open). Native background tracking would need an Expo/React Native wrapper.
- **Push** is in-app (SSE) + SMS. Add FCM for closed-app push.
- **REST only** (no GraphQL). SQLite handles a small pilot; move to PostgreSQL before scaling to several cities (queries are isolated in `src/app.js`).
- **Legal:** paid passenger carriage on private bikes is regulated in India (permits, insurance, aggregator rules). Get legal advice on the cost-sharing model before launch.
- Alwar town coordinates in `PLACES` / `seed.js` are approximate.
