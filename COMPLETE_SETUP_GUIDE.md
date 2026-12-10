# RuralRide — Complete Step-by-Step Guide (from zero to a running pilot)

This guide assumes **you have never set up a server before**. Follow the parts in order.
Every command is written exactly as you should type it. Lines starting with `#` are comments, do not type them.

**Parts**
1. What you are building (2 minutes)
2. Install the tools on your computer
3. Get the project and check it works (tests)
4. Run it on your computer
5. Create your Admin account
6. Try the whole flow yourself (rider + passenger + parcel)
7. Test on a real phone (GPS needs HTTPS)
8. Turn on real SMS (MSG91)
9. Turn on real payments (Razorpay)
10. Put it on the internet (VPS + domain + HTTPS)
11. Daily operation: backups, updates, logs
12. Alwar pilot launch checklist
13. Troubleshooting
14. Where things are in the code

---

## 1. What you are building

One program (a Node.js server) that provides:
- the **API** (login, trips, bookings, parcels, payments, tracking),
- the **rider/passenger app** at `/` (a web app that installs on the phone like a normal app),
- the **admin panel** at `/admin`,
- a **database** (one file, SQLite, stored in the `data` folder).

Nothing else is needed to run it: no separate database server, no `npm install`.

---

## 2. Install the tools on your computer

### 2.1 Install Node.js 22 (required)
1. Open https://nodejs.org in your browser.
2. Download the **LTS 22.x** version (the version number must be **22.5 or higher**; any 22.x LTS is fine).
3. Run the installer. Click Next, accept defaults, Finish.
4. Close and re-open your terminal:
   - **Windows:** press the Windows key, type `PowerShell`, open **Windows PowerShell**.
   - **Mac:** press Cmd+Space, type `Terminal`, press Enter.
   - **Linux:** open your Terminal.
5. Check the install:
```bash
node -v
```
You must see `v22.x.x`. If it shows a smaller number (for example v18), the old Node is still first on your system — uninstall the old one and reinstall Node 22.

### 2.2 Install a code editor (optional but useful)
Download **Visual Studio Code** from https://code.visualstudio.com and install it.

### 2.3 Get a modern browser
Use **Google Chrome**. You will use it on the computer and on the phone.

---

## 3. Get the project and check that it works

### 3.1 Put the project folder on your computer
Download `ruralride-complete.zip` from this chat and unzip it. The folder must look like this:
```
ruralride/
  package.json
  Dockerfile
  docker-compose.yml
  .env.example
  README.md
  COMPLETE_SETUP_GUIDE.md      (this file)
  deploy/Caddyfile
  public/  app.html  admin.html  sw.js  manifest.webmanifest  icon.svg
  src/     app.js  db.js  lib.js  services.js  server.js  seed.js
  test/    api.test.js
```
> The file `ruralride-complete.zip` contains all of these. Unzip it (right-click → Extract All on Windows, double-click on Mac).

Put the folder somewhere easy, for example `C:\ruralride` (Windows) or `~/ruralride` (Mac/Linux).

### 3.2 Open a terminal inside the folder
- **Windows:** open the folder in File Explorer, click the address bar, type `powershell`, press Enter.
- **Mac/Linux:**
```bash
cd ~/ruralride
```
Check you are in the right place:
```bash
ls          # Windows PowerShell: dir
```
You should see `package.json`, `src`, `public`, `test`.

### 3.3 Run the automatic tests
```bash
npm test
```
Expected result at the end:
```
# pass 5
# fail 0
```
This proves the login, trip matching, fees, parcels, OTPs, refunds and admin rules work on your machine.
(A yellow "ExperimentalWarning: SQLite" line may appear on some setups; it is harmless.)

If it fails, go to Part 13.

---

## 4. Run it on your computer

### 4.1 Create a local settings file
In the `ruralride` folder create a new file named exactly `.env` (with the dot, no `.txt`).
- In VS Code: File → New File → paste the text below → Save As `.env`.
- Windows note: if Notepad saves it as `.env.txt`, choose "Save as type: All files".

Paste this (change the phone number and password to yours):
```
NODE_ENV=development
PORT=3000
JWT_SECRET=any-long-random-text-for-local-testing-123456
ADMIN_PHONES=9876543210
ADMIN_PASSWORD=ChooseAStrongPassword123
BASE_URL=http://localhost:3000
```
Meaning:
- `NODE_ENV=development` → OTP codes are shown on screen (no SMS needed for testing).
- `ADMIN_PHONES` → the mobile number that will become Admin. **Use a number you have NOT used as a rider/passenger in the app.**
- `ADMIN_PASSWORD` → second lock for the admin login.

### 4.2 (Optional) Add demo riders and trips
```bash
node src/seed.js
```
This prints `Seeded demo riders 9000000001-3 with trips.` It creates 3 verified riders with trips leaving 3 hours from now:
| Rider phone | Route |
|---|---|
| 9000000001 | Alwar → Behror |
| 9000000002 | Alwar → Tijara |
| 9000000003 | Rajgarh → Alwar |

> The trips are timed from the moment you run the seed. If you test later than 3 hours after, run `node src/seed.js` again for fresh trips. (It safely skips users that already exist and adds new trips.)

### 4.3 Start the server
```bash
node --env-file=.env --disable-warning=ExperimentalWarning src/server.js
```
You should see:
```
RuralRide running on :3000  (app: /  admin: /admin)
```
Leave this terminal window open. To stop the server press `Ctrl + C`.

### 4.4 Open it
In Chrome on the same computer:
- App: http://localhost:3000
- Admin: http://localhost:3000/admin
- Health check: http://localhost:3000/healthz (shows `{"ok":true,...}`)

The database file is created automatically at `data/ruralride.db`.

> `npm start` also works, but it does **not** read the `.env` file. Use the long command above (or set the variables yourself) whenever you want your settings applied.

---

## 5. Create your Admin account

1. Open http://localhost:3000/admin
2. Type the phone number you put in `ADMIN_PHONES` → **Send OTP**.
3. A grey line `DEV OTP: 123456` appears (development mode). Type that number in the OTP box.
4. Type your `ADMIN_PASSWORD` → **Sign in**.
5. You see the Dashboard. The first login creates the admin account.

Tabs you will use: **KYC**, **Vehicles**, **Users**, **Settings** (fee %), **Safety** (SOS), **Disputes**, **Payments**, **Audit**.

Set the platform fees (1–2%):
1. Admin → **Settings**.
2. Change `rider_fee_pct` and `passenger_fee_pct` (allowed range 0–2, default 1.5).
3. Click **Save**. New bookings use the new values; old bookings keep the fee they were booked with.

Other settings: `max_ppk_rupees` (highest allowed ₹/km per seat), `parcel_rate_rupees_km`, `min_fare_rupees`, `match_radius_km` (how far from the route a pickup can be), `cancel_window_min` and `cancel_penalty_pct` (late-cancel rule).

---

## 6. Try the whole flow yourself

You will play three people. Use **three different browsers/windows** so logins do not clash: normal Chrome window, Chrome **Incognito** window, and (optional) another browser like Edge/Firefox.

> GPS: on your computer, `http://localhost` counts as secure, so the browser can give a location. The app **requires** location permission — click **Allow** when Chrome asks. To pretend to be at a place, see step 6.7.

### 6.1 Window 1 — the Rider
1. Open http://localhost:3000
2. Enter mobile `9111111111` → **OTP भेजें / Send OTP**. Read `DEV OTP` on screen, type it.
3. Type name (e.g. `Ramesh`), tap the **Rider** tile, tap **Login**.
4. Allow location.
5. Tap **Profile (प्रोफ़ाइल)** → fill name, age, address, emergency contact name + mobile → **Save**.
6. In the same page under **KYC**: choose *Aadhaar*, type the last 4 digits (e.g. `1234`), choose a photo (any picture; on a phone this opens the camera) → **Save**. Status becomes "Under review".
7. Back → **Vehicles** → enter vehicle number in the format `RJ02AB1234`, model `Splendor` → **Save**. Status: pending.

### 6.2 Window 3 (or a new tab) — Admin approves
1. Open http://localhost:3000/admin and sign in (Part 5).
2. **KYC** tab → you see Ramesh with the document photo → click **Approve**.
3. **Vehicles** tab → click **Approve** next to RJ02AB1234.

### 6.3 Rider creates a trip
1. In the rider window: Back → **New trip (नई ट्रिप बनाएँ)**.
2. Vehicle: RJ02AB1234. **From**: tap the button → choose *Alwar*. **To**: choose *Behror*.
3. Departure: leave default (one hour from now) or pick a time.
4. Seats: 1. Parcel capacity: 10. Rupees per km: 2.
5. **Save**. (The route is fetched from the free OSRM road service; if it is unreachable, a straight line is used.)

### 6.4 Window 2 (Incognito) — the Passenger
1. Open http://localhost:3000 in an Incognito window.
2. Mobile `9222222222` → OTP → name `Sita` → tap **Passenger** tile → Login → Allow location.
3. Tap **Find a ride**. **From**: choose *Alwar*. **To**: choose *Behror*. **Search**.
4. You see Ramesh's trip with the price (fare + fee). Tap **Book • Cash** (or **Book • UPI**).
5. Tap **My bookings (मेरी बुकिंग)** → status "Requested".

Try this too: search *From Behror To Alwar* → "Nothing found". The app only matches trips going in the **same direction**.

### 6.5 Rider accepts
1. Rider window: **My trips**. You see Sita's request with the fare you will receive.
2. Tap **Accept**.
3. Passenger window: **My bookings** now shows **a 4-digit pickup code** in a yellow box. If you chose UPI, a **Pay now** button appears; in test mode it pays instantly (`✔ (test mode)`).

### 6.6 Start, pick up, finish
1. Rider window → **My trips** → **▶ Start trip**. (The browser starts sharing the rider's location automatically.)
2. Tap **🔑 Enter pickup code** → type the code shown on the passenger's screen → OK. Booking becomes "In progress".
3. Passenger: **My bookings** → **📍 Live track** shows the map with the rider.
4. Rider: **✔ Deliver / drop** to drop the passenger (rides need no code), then **🏁 Complete trip**.
5. Passenger: tap the stars ★ to rate. Rider: **Earnings** shows gross, fee, and what you receive.
6. Admin → Dashboard shows revenue (both fees). **Payments** tab shows the ledger. **Audit** shows every admin action.

### 6.7 Faking GPS on a computer (to test tracking and geofence)
In Chrome: press `F12` → three-dot menu (⋮) → **More tools → Sensors** → under **Location** choose **Other…** and type a latitude/longitude:
- Alwar start point: `27.5665`, `76.61`
- Somewhere between Alwar and Behror: `27.7272`, `76.443`
- Behror: `27.888`, `76.276`

Changing the sensor location while the trip is started makes the rider marker move on the passenger's map. Being within 300 m of the pickup sends "Rider has arrived"; leaving the start area changes the trip to "ongoing"; being within 300 m of the destination sends "Destination reached".

### 6.8 Test a parcel
1. Passenger window → **Send parcel (पार्सल भेजें)**.
2. Choose From/To, weight `2`, type `Medicines`, receiver name, receiver mobile (10 digits), optional photo → **Search** → **Book**.
3. Rider accepts in **My trips**. Passenger now sees two codes: **pickup code** and **delivery code**.
4. Rider starts the trip, taps **Enter pickup code** (sender's code). At that moment the receiver gets an SMS with the delivery code. (In development, the SMS text is printed in the server terminal window as `[SMS -> phone] ...`.)
5. Rider taps **Deliver** and types the **delivery code**. Parcel is completed. The trip can only be completed after all parcels are delivered.

### 6.9 Test safety
- Passenger: tap the red **SOS** button at the top → confirm. Admin → **Safety** tab shows the incident with a map link; the emergency contact number receives an SMS (see the terminal in development).
- Rider or passenger: **My bookings → 👪 Share with family** → type a mobile number → a tracking link is SMSed (printed in the terminal).

### 6.10 Test cancellation and refunds
1. Book a UPI ride, get it accepted, pay (test mode).
2. Tap **Cancel** on the booking. If the trip leaves in less than 60 minutes you are charged the late-cancel penalty (20% of fare by default); the rest is refunded. Admin → **Payments** shows the refund row.

### 6.11 Test blocking
Admin → **Users** → **Block** next to a user → that user is logged out immediately (next request) and cannot log in.

---

## 7. Test on a real phone (needs HTTPS)

Phones only give GPS and allow "Install app" on **HTTPS** pages. `http://192.168.x.x:3000` will show "Location access is required". The easiest fix for testing is a temporary HTTPS tunnel.

### Option A — Cloudflare quick tunnel (free, no account)
1. Keep the server running (Part 4.3).
2. Install `cloudflared` from https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/ (choose your operating system).
3. In a **second** terminal run:
```bash
cloudflared tunnel --url http://localhost:3000
```
4. It prints a link like `https://something-random.trycloudflare.com`. Open that link on your phone (any network, mobile data works).
5. Every time you restart the tunnel the link changes.

### Option B — ngrok (free account)
1. Sign up at https://ngrok.com, install ngrok, and add your auth token as shown in their dashboard.
2. Run:
```bash
ngrok http 3000
```
3. Open the `https://....ngrok-free.app` link on your phone.

### On the phone
1. Open the HTTPS link in Chrome.
2. Log in, tap **Allow** for location (choose "Precise" location if asked).
3. Chrome menu (⋮) → **Add to Home screen / Install app**. The app icon now sits on the phone like any app.
4. Do a real ride test with two phones: one as rider (start the trip and keep the app **open and screen on**), one as passenger (watch **Live track**).

Important limitation: this is a web app. When the rider locks the screen or switches apps, the phone may pause GPS sending. During a trip, the rider should keep the app open. (A native app would be needed to remove this limit.)

Set `BASE_URL` in `.env` to your tunnel/domain link if you want "share with family" SMS links to open correctly.

---

## 8. Turn on real SMS (MSG91)

OTP login needs a real SMS provider once you leave your own computer. The code has an MSG91 connector. **It is written from MSG91's public API but I could not test it with a live account**, so expect to adjust one small function (Part 8.5).

### 8.1 Legal/registration steps in India (do this first — it takes days)
Indian SMS needs **DLT registration**: a registered business/entity, a registered **Sender ID** (6 letters, e.g. `RRIDEX`) and approved **templates** for each kind of message. MSG91's dashboard guides you through it. You need these templates:
1. Login OTP — `RuralRide OTP: {#var#}. Valid 5 minutes. Do not share.`
2. Parcel delivery code — `RuralRide: a parcel is on its way to you. Delivery code: {#var#}. Share it only when you receive the parcel.`
3. SOS alert — `EMERGENCY: {#var#} pressed SOS on RuralRide. Location: {#var#}`
4. Share trip — `{#var#} shared a live trip with you: {#var#}`

### 8.2 Create the MSG91 account
1. Sign up at https://msg91.com, finish business verification, complete DLT with your sender ID.
2. In the dashboard create a **Flow/Template** for each message above and note each **Template ID**.
3. Copy your **Auth Key** from the dashboard.

### 8.3 Put keys in `.env`
```
SMS_PROVIDER=msg91
MSG91_AUTH_KEY=your-auth-key
MSG91_TEMPLATE_ID=your-template-id
```
Also remove `DEV_OTP` (or set `NODE_ENV=production`) so OTPs are no longer shown on screen.

### 8.4 Restart and test
Restart the server. Request an OTP with your own number. The SMS must arrive. Check the terminal for `SMS failed <status>` messages if it does not.

### 8.5 The one thing to adjust
Open `src/services.js`, find `makeSms`. It sends one template ID and passes the text as `message`. MSG91 templates use **variables** that must match the names in your template (for example `VAR1`). You need to (a) use one template ID per message type and (b) send the variable values instead of the whole sentence. The five places that call `sms.send(...)` are in `src/app.js` (search for `sms.send`). A developer can do this in about an hour; until then keep `SMS_PROVIDER=console` for private testing.

---

## 9. Turn on real payments (Razorpay)

### 9.1 Account and test keys
1. Sign up at https://razorpay.com. Test mode works before business verification.
2. Dashboard → switch to **Test Mode** → **Account & Settings → API Keys → Generate Test Key**. Copy **Key Id** (`rzp_test_...`) and **Key Secret**.

### 9.2 Settings in `.env`
```
PAYMENT_PROVIDER=razorpay
RAZORPAY_KEY_ID=rzp_test_xxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxx
RAZORPAY_WEBHOOK_SECRET=choose-a-long-random-text
```
Restart the server.

### 9.3 Webhook (backup confirmation)
1. Razorpay Dashboard → **Account & Settings → Webhooks → Add**.
2. URL: `https://YOUR-DOMAIN/api/webhooks/razorpay` (needs your public HTTPS address — see Part 7 or 10).
3. Secret: the same value as `RAZORPAY_WEBHOOK_SECRET`.
4. Tick the event **payment.captured** → Save.

### 9.3 Test a payment
Book a UPI ride, get it accepted, tap **Pay now**. Razorpay's checkout opens. Use the test payment details shown in Razorpay's documentation ("Test Card Details" / test UPI ID). After success the booking shows `paid`.

### 9.4 Go live
1. Complete Razorpay business/KYC verification.
2. Generate **Live** keys, replace the test keys in `.env`, restart.
3. Do one real ₹10+ payment and one refund (cancel) to be sure.
4. Remember: rider payouts are only **recorded** in the ledger (`payments` table, kind `payout`). The system does not automatically transfer money to riders. In the pilot, pay riders manually (UPI/bank) from Razorpay settlements, using **Admin → Payments** and the rider's **Earnings** as the reference. Automatic payouts need Razorpay Route/RazorpayX and business approval.

---

## 10. Put it on the internet (VPS + domain + HTTPS)

### 10.1 Buy the pieces
1. A **domain name** (for example `ruralride.in`) from any registrar.
2. A **VPS** (small cloud server): 1 vCPU, 1–2 GB RAM, 20+ GB disk, **Ubuntu 24.04**, preferably in an India (Mumbai) region. Any provider works (DigitalOcean, Hetzner, AWS Lightsail, Vultr, etc.).
3. Note the server's **public IP address**.

### 10.2 Point the domain to the server
In your registrar's DNS settings add an **A record**: name `ride` (or `@`), value = your server IP. Wait 5–30 minutes. Check:
```bash
ping ride.yourdomain.com
```
It must show your server IP.

### 10.3 Log in to the server
From your computer's terminal (Windows 10/11 PowerShell, Mac, Linux all have `ssh`):
```bash
ssh root@YOUR_SERVER_IP
```
Type `yes` when asked, then the password (or use the SSH key your provider set up).

### 10.4 Basic server security and Docker
Run these one by one on the server:
```bash
apt update && apt upgrade -y
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw --force enable
curl -fsSL https://get.docker.com | sh
docker --version
docker compose version
```
Both version commands must print a version.

### 10.5 Upload the project to the server
From your **own computer** (a new terminal, not the server one), in the folder that **contains** `ruralride`:
```bash
scp -r ruralride root@YOUR_SERVER_IP:/opt/ruralride
```
(Windows PowerShell supports `scp` too.) Do not upload your local `data` folder or local `.env`; if you did, delete them on the server in the next step.

### 10.6 Configure on the server
```bash
ssh root@YOUR_SERVER_IP
cd /opt/ruralride
rm -rf data .env
cp .env.example .env
```
Generate two secrets (run twice and copy each result):
```bash
openssl rand -hex 32
```
Edit the file:
```bash
nano .env
```
Fill in (example):
```
NODE_ENV=production
PORT=3000
BASE_URL=https://ride.yourdomain.com
DB_PATH=/data/ruralride.db
JWT_SECRET=<first random value>
OTP_SECRET=<second random value>
ADMIN_PHONES=9XXXXXXXXX
ADMIN_PASSWORD=<a long strong password>
SMS_PROVIDER=msg91                (or console until DLT is ready — see warning below)
MSG91_AUTH_KEY=...
MSG91_TEMPLATE_ID=...
PAYMENT_PROVIDER=razorpay          (or mock while testing)
RAZORPAY_KEY_ID=...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
TRUST_PROXY=1
```
Save in nano: press `Ctrl+O`, Enter, then `Ctrl+X`.

> **Warning:** in production mode (`NODE_ENV=production`) OTPs are **not** shown on screen. If SMS is not working yet you cannot log in. To test the server before SMS is ready, temporarily add the line `DEV_OTP=1` — **remove it before real users use the app**, otherwise anyone can log in as anyone.
> Never lose `JWT_SECRET`: changing it logs every user out.

Set your domain in the web-server config:
```bash
nano deploy/Caddyfile
```
Change `ride.example.com` to your real domain (`ride.yourdomain.com`). Save (`Ctrl+O`, Enter, `Ctrl+X`).

### 10.7 Start everything
```bash
docker compose up -d --build
```
The first time this downloads images and builds (a few minutes). Check:
```bash
docker compose ps
docker compose logs -f app
```
You should see `RuralRide running on :3000`. Press `Ctrl+C` to leave the logs (the app keeps running).

Caddy gets a free HTTPS certificate automatically on the first visit (ports 80 and 443 must be open and DNS must be correct). Open:
- https://ride.yourdomain.com/healthz → `{"ok":true,...}`
- https://ride.yourdomain.com → the app
- https://ride.yourdomain.com/admin → admin login

### 10.8 Create the admin on the live server
Same as Part 5 but at your live `/admin` URL, using the number in `ADMIN_PHONES` and the password in `.env`.

---

## 11. Daily operation

### 11.1 See logs / restart / stop
```bash
cd /opt/ruralride
docker compose logs --tail 100 app     # recent logs
docker compose restart app             # restart
docker compose down                    # stop everything (data is kept)
docker compose up -d                   # start again
```

### 11.2 Back up the database (do this daily)
```bash
cd /opt/ruralride
docker compose exec app node --disable-warning=ExperimentalWarning -e "const {DatabaseSync}=require('node:sqlite');new DatabaseSync('/data/ruralride.db').exec(\"VACUUM INTO '/data/backup-$(date +%F).db'\")"
docker cp $(docker compose ps -q app):/data/backup-$(date +%F).db /root/backups/
```
First create the folder once: `mkdir -p /root/backups`. Then copy backups **off the server** regularly (to your computer with `scp`, or to cloud storage). A backup on the same server does not protect you if the server is lost.
(If you run the command twice on the same day it fails because the backup file already exists — delete it first with `docker compose exec app rm /data/backup-$(date +%F).db`.)

To automate: `crontab -e` and add a line that runs the two commands each night (ask for a ready script if you want).

### 11.3 Update the app after code changes
1. Upload the changed files again (`scp` as in 10.5, but **never overwrite `.env` or the data volume**).
2. On the server:
```bash
cd /opt/ruralride
docker compose up -d --build
```
The database is in a Docker volume, so it survives updates.

### 11.4 What to check every day
- Admin → **KYC** and **Vehicles**: approve new riders quickly (riders cannot post trips until approved).
- Admin → **Safety**: any open SOS must be handled immediately (call the user, use the map link).
- Admin → **Disputes**: resolve, and refund if needed (enter the refund amount in rupees).
- Admin → **Payments**: rows with kind `payout` and status `due` are what you owe riders; rows with kind `due` are fees riders owe you for cash trips.

---

## 12. Alwar pilot launch checklist

**Before launch**
- [ ] Legal advice taken on carrying paying passengers on private bikes (permits, insurance, aggregator rules) and on storing ID documents (DPDP Act, privacy policy, terms of use).
- [ ] DLT-registered SMS working (OTP arrives within seconds).
- [ ] Razorpay live keys, one real payment and one refund tested.
- [ ] `DEV_OTP` removed; `NODE_ENV=production`; strong `ADMIN_PASSWORD`; secrets not shared.
- [ ] Backups running and one **restore** tested.
- [ ] Admin settings reviewed: fee % (1–2), `max_ppk_rupees`, `match_radius_km`, cancellation rules.
- [ ] Alwar place coordinates checked and extra villages added (Part 14).
- [ ] Every rider phone tested: GPS permission granted, "Install app" done, battery saver off for Chrome.

**Soft launch (week 1–2)**
1. Recruit 5–10 riders on 2–3 routes (for example Alwar–Behror, Alwar–Tijara, Alwar–Rajgarh).
2. Verify them in person (look at the real ID and RC, then approve in admin).
3. Onboard 20–30 passengers by hand; sit with them for the first booking.
4. Ask riders to keep the app **open** while driving.
5. Read every SOS/dispute the same day; call users after their first trips.

**Measure:** completed trips per week, accept rate, cancellations, average rating, share of online vs cash, fee revenue (Admin → Dashboard).

---

## 13. Troubleshooting

| Problem | Cause → Fix |
|---|---|
| `node -v` shows below v22 | Old Node installed → install Node 22 LTS, reopen terminal |
| `npm test` says command not found | Node not installed/in PATH → redo Part 2 |
| `Cannot find module ...` | A file is missing from your folder → compare with the list in 3.1 |
| `EADDRINUSE :3000` | Something already uses port 3000 → stop the other program or set `PORT=3001` in `.env` |
| `JWT_SECRET must be set in production` | `NODE_ENV=production` but no secret → set `JWT_SECRET` |
| Settings in `.env` seem ignored (local) | You used `npm start`; use `node --env-file=.env --disable-warning=ExperimentalWarning src/server.js` |
| App says "Location access is required" | Location blocked or page is not HTTPS. On phone use the HTTPS link; Chrome → lock icon → Permissions → Location → Allow, then reload |
| No OTP on screen | You are in production mode → read the SMS, or temporary `DEV_OTP=1` (testing only) |
| "too many OTP requests" | Limit is 5 per hour per number and 10 per minute per IP → wait, or use another number |
| Admin login says "admin password required" | Wrong/missing `ADMIN_PASSWORD` or not set in `.env` |
| Your admin number logs in as a normal user | That number was already registered as rider/passenger before it was added to `ADMIN_PHONES` → use a fresh number (or delete that user row from the database) |
| "complete KYC verification first" | Admin has not approved the rider's KYC yet |
| "vehicle not verified yet" | Admin → Vehicles → Approve |
| "invalid registration number" | Use format like `RJ02AB1234` (spaces/dashes are fine) |
| Search shows "Nothing found" | Pickup/drop are farther than `match_radius_km` from the route, direction is opposite, no seats left, trip already started or departure date is outside the next 7 days |
| "trip is not open for booking" | Trip already ongoing/completed/cancelled — passengers can only book scheduled/started trips |
| Live map does not move | Rider must press **Start trip**, keep the app open, and allow location; on a computer use DevTools Sensors (6.7) |
| Parcel cannot be delivered | Use the delivery code (not the pickup code); it is shown on the sender's screen and SMSed to the receiver |
| HTTPS certificate not issued (Caddy) | DNS not pointing to the server yet, or ports 80/443 closed → check `ping`, `ufw status`, `docker compose logs caddy` |
| Docker: permission denied on `/data` | Rebuild: `docker compose down && docker compose up -d --build` |
| Everyone logged out after update | `JWT_SECRET` changed → keep it the same |
| Payment stuck "created" | Razorpay checkout not completed, wrong keys, or the webhook URL/secret is wrong → check Razorpay dashboard and `docker compose logs app` |

---

## 14. Where things are in the code (for a developer)

| File | Purpose |
|---|---|
| `src/server.js` | Starts the server (reads `PORT`, `DB_PATH`) |
| `src/app.js` | All API routes, business rules, admin routes, security headers, rate limits |
| `src/db.js` | Database tables and **default settings** (fees, radius, penalty) |
| `src/lib.js` | JWT, OTP, route projection/matching maths, money helpers |
| `src/services.js` | SMS (console/MSG91), payments (mock/Razorpay), live-push hub |
| `src/seed.js` | Demo riders and trips |
| `public/app.html` | Rider + passenger app: screens, Hindi/English texts (`L` object), Alwar place list (`PLACES`) |
| `public/admin.html` | Admin panel |
| `public/sw.js`, `manifest.webmanifest`, `icon.svg` | Installable app + offline shell |
| `test/api.test.js` | Automatic tests |

**Add a village/town to the place list:** in `public/app.html` find `const PLACES = {` and add `'Name / नाम': [latitude, longitude],`. Get coordinates by right-clicking a spot in Google Maps and clicking the numbers shown. Do the same in `src/seed.js` if you want demo data there. Users can also pick any spot with **🗺 On map**.

**Change a default fee/limit permanently:** edit `DEFAULT_SETTINGS` in `src/db.js` **before the first run**; after that use Admin → Settings (defaults are only inserted once).

**Reset everything on your computer:** stop the server, delete the `data` folder, start again.

**Ideas for the next version:** automatic rider payouts (RazorpayX), FCM push notifications, an Expo/React Native app for background GPS, PostgreSQL, a ratings-based rider ranking, women-only trips, multi-language beyond Hindi/English.
