# Complete Supabase Setup Guide: Database Schema, Seed Dataset & Phone OTP Auth

This guide provides end-to-end, production-grade instructions to set up **Supabase** as the backend database and authentication provider for **RuralRide** (or any ride-sharing & parcel delivery platform).

---

## Table of Contents
1. [Prerequisites & Supabase Project Creation](#1-prerequisites--supabase-project-creation)
2. [Environment Configuration & API Keys](#2-environment-configuration--api-keys)
3. [Complete PostgreSQL Database Schema](#3-complete-postgresql-database-schema)
4. [Complete Seed Dataset (SQL)](#4-complete-seed-dataset-sql)
5. [Configuring Phone OTP Authentication](#5-configuring-phone-otp-authentication)
   - [5.1 Enable Phone Provider in Dashboard](#51-enable-phone-provider-in-dashboard)
   - [5.2 Setting Up Test Phone Numbers & Fixed OTPs (Free / Local Dev)](#52-setting-up-test-phone-numbers--fixed-otps-free--local-dev)
   - [5.3 Production SMS Gateways (Twilio, MessageBird, or MSG91 Webhook)](#53-production-sms-gateways-twilio-messagebird-or-msg91-webhook)
6. [Code Implementation: Backend & Frontend](#6-code-implementation-backend--frontend)
   - [6.1 Node.js Backend Integration](#61-nodejs-backend-integration)
   - [6.2 Frontend Client Integration (Vanilla JS / Web)](#62-frontend-client-integration-vanilla-js--web)
7. [Storage Buckets for KYC & Vehicle Photos](#7-storage-buckets-for-kyc--vehicle-photos)
8. [Realtime Setup (Live GPS & In-App Chat)](#8-realtime-setup-live-gps--in-app-chat)
9. [Step-by-Step Testing & Verification](#9-step-by-step-testing--verification)
10. [Troubleshooting & Common Pitfalls](#10-troubleshooting--common-pitfalls)

---

## 1. Prerequisites & Supabase Project Creation

### Step 1.1: Create an Account & Project
1. Go to [https://supabase.com](https://supabase.com) and click **Start your project** (sign in with GitHub or email).
2. Click **New project** from the dashboard.
3. Fill in the project details:
   - **Name**: `ruralride` (or your preferred name)
   - **Database Password**: Choose a strong password (save this securely; needed for direct PostgreSQL connections).
   - **Region**: Choose the closest region to your users (e.g., `ap-south-1` (Mumbai) for India).
   - **Pricing Plan**: Free tier is sufficient for pilot testing.
4. Click **Create new project** and wait 1–2 minutes for the database instance to provision.

---

## 2. Environment Configuration & API Keys

### Step 2.1: Find Your API Keys
1. In your Supabase Dashboard, click on the **Project Settings** (gear icon at bottom left).
2. Go to **API** in the sidebar.
3. Note down the following values:
   - **Project URL**: `https://<your-project-ref>.supabase.co`
   - **anon / public key**: Safe to use in browser frontend.
   - **service_role key**: Secret key that bypasses Row Level Security (RLS). **Only use in backend Node.js services, never expose in client code.**

### Step 2.2: Update Your `.env` File
In your project directory, configure your `.env` file:

```env
NODE_ENV=development
PORT=3000

# Supabase Credentials
SUPABASE_URL=https://xxxxxxxxxxxxxxxxxxxx.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# Admin Phone Number (E.164 format: +91 followed by 10 digits)
ADMIN_PHONES=+919887087343
ADMIN_PASSWORD=YourSecureAdminPassword123

# SMS Provider: 'supabase'
SMS_PROVIDER=supabase
```

---

## 3. Complete PostgreSQL Database Schema

Open your Supabase Dashboard, go to **SQL Editor** (left menu), click **New Query**, paste the entire SQL script below, and click **Run**.

This script sets up:
- Core tables matching RuralRide features (profiles, vehicles, trips, orders, payments, messages, reviews, incidents, disputes, audit, settings).
- Foreign keys with referential integrity.
- Automatic profile synchronization trigger when a user logs in via Supabase Phone Auth.
- Performance indexes.
- Row Level Security (RLS) policies.

```sql
-- ============================================================================
-- 1. EXTENSIONS
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 2. PUBLIC PROFILES / USERS TABLE
-- Synced with auth.users (Supabase Auth)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    phone TEXT UNIQUE NOT NULL,
    name TEXT DEFAULT '',
    role TEXT CHECK (role IN ('passenger', 'rider', 'admin')) DEFAULT 'passenger',
    lang TEXT DEFAULT 'hi' CHECK (lang IN ('hi', 'en')),
    photo_url TEXT,
    age INT,
    address TEXT,
    email TEXT,
    emergency_name TEXT,
    emergency_phone TEXT,
    kyc_status TEXT DEFAULT 'none' CHECK (kyc_status IN ('none', 'pending', 'verified', 'rejected')),
    kyc_doc_type TEXT,
    kyc_doc_last4 TEXT,
    kyc_photo_url TEXT,
    kyc_note TEXT,
    blocked BOOLEAN DEFAULT FALSE,
    rating_sum INT DEFAULT 0,
    rating_cnt INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 3. VEHICLES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.vehicles (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type TEXT DEFAULT 'bike',
    reg_no TEXT UNIQUE NOT NULL,
    model TEXT NOT NULL,
    licence_no TEXT,
    doc_photo_url TEXT,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
    note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 4. TRIPS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.trips (
    id BIGSERIAL PRIMARY KEY,
    rider_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    vehicle_id BIGINT NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
    src_name TEXT NOT NULL,
    src_lat DOUBLE PRECISION NOT NULL,
    src_lng DOUBLE PRECISION NOT NULL,
    dst_name TEXT NOT NULL,
    dst_lat DOUBLE PRECISION NOT NULL,
    dst_lng DOUBLE PRECISION NOT NULL,
    route_json JSONB, -- Coordinates array: [[lat, lng], [lat, lng], ...]
    depart_at TIMESTAMPTZ NOT NULL,
    seats INT NOT NULL DEFAULT 1,
    seats_left INT NOT NULL DEFAULT 1,
    parcel_kg DOUBLE PRECISION NOT NULL DEFAULT 10,
    parcel_left DOUBLE PRECISION NOT NULL DEFAULT 10,
    ppk INT NOT NULL, -- Paise per km (or rupees/km in integer cents)
    status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'started', 'ongoing', 'completed', 'cancelled')),
    last_lat DOUBLE PRECISION,
    last_lng DOUBLE PRECISION,
    last_ts TIMESTAMPTZ,
    arrived BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trips_status_depart ON public.trips(status, depart_at);
CREATE INDEX IF NOT EXISTS idx_trips_rider ON public.trips(rider_id);

-- ============================================================================
-- 5. ORDERS TABLE (Ride Bookings & Parcels)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
    id BIGSERIAL PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('ride', 'parcel')),
    trip_id BIGINT NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    pickup_name TEXT NOT NULL,
    pickup_lat DOUBLE PRECISION NOT NULL,
    pickup_lng DOUBLE PRECISION NOT NULL,
    drop_name TEXT NOT NULL,
    drop_lat DOUBLE PRECISION NOT NULL,
    drop_lng DOUBLE PRECISION NOT NULL,
    distance_km DOUBLE PRECISION NOT NULL,
    seats INT DEFAULT 1,
    weight_kg DOUBLE PRECISION DEFAULT 0,
    parcel_type TEXT,
    notes TEXT,
    parcel_photo_url TEXT,
    receiver_name TEXT,
    receiver_phone TEXT,
    fare INT NOT NULL, -- in paise (integer)
    pfee INT NOT NULL DEFAULT 0, -- passenger fee
    rfee INT NOT NULL DEFAULT 0, -- rider fee
    penalty INT DEFAULT 0,
    pay_mode TEXT DEFAULT 'cash' CHECK (pay_mode IN ('cash', 'online')),
    pay_status TEXT DEFAULT 'unpaid' CHECK (pay_status IN ('unpaid', 'paid', 'refunded')),
    status TEXT DEFAULT 'requested' CHECK (status IN ('requested', 'accepted', 'rejected', 'ongoing', 'delivered', 'completed', 'cancelled')),
    pickup_otp TEXT,
    delivery_otp TEXT,
    arrived BOOLEAN DEFAULT FALSE,
    settled BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_trip ON public.orders(trip_id);
CREATE INDEX IF NOT EXISTS idx_orders_user ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);

-- ============================================================================
-- 6. PAYMENTS & TRANSACTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.payments (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT REFERENCES public.orders(id) ON DELETE SET NULL,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    kind TEXT CHECK (kind IN ('booking', 'fee', 'refund', 'payout')),
    amount INT NOT NULL, -- in paise
    status TEXT CHECK (status IN ('created', 'authorized', 'captured', 'failed', 'refunded')),
    provider TEXT DEFAULT 'razorpay',
    provider_ref TEXT,
    provider_pay TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 7. IN-APP MESSAGES & CHAT
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.messages (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    from_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    ts TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_order ON public.messages(order_id);

-- ============================================================================
-- 8. REVIEWS & RATINGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.reviews (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    from_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    to_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    stars INT NOT NULL CHECK (stars BETWEEN 1 AND 5),
    comment TEXT,
    ts TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(order_id, from_id)
);

-- ============================================================================
-- 9. SAFETY INCIDENTS (SOS) & DISPUTES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.incidents (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    trip_id BIGINT REFERENCES public.trips(id) ON DELETE SET NULL,
    note TEXT,
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    status TEXT DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
    ts TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.disputes (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    order_id BIGINT REFERENCES public.orders(id) ON DELETE SET NULL,
    note TEXT NOT NULL,
    status TEXT DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'rejected')),
    resolution TEXT,
    ts TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 10. SYSTEM SETTINGS & AUDIT LOG
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.audit_log (
    id BIGSERIAL PRIMARY KEY,
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id TEXT,
    detail JSONB,
    ts TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 11. AUTOMATIC PROFILE TRIGGER (ON AUTH.USERS INSERT)
-- Whenever a user verifies phone OTP, create row in public.profiles
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.profiles (id, phone, role)
  VALUES (
    NEW.id,
    NEW.phone,
    COALESCE(NEW.raw_user_meta_data->>'role', 'passenger')
  )
  ON CONFLICT (id) DO UPDATE
  SET phone = EXCLUDED.phone;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 12. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- Profiles: Anyone authenticated can view other active users, user can update own profile
CREATE POLICY "Public profiles are viewable by authenticated users"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id);

-- Vehicles: View verified vehicles or own vehicles
CREATE POLICY "Vehicles viewable by everyone"
  ON public.vehicles FOR SELECT
  TO authenticated
  USING (status = 'verified' OR user_id = auth.uid());

CREATE POLICY "Riders can insert their own vehicles"
  ON public.vehicles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Trips: Scheduled/started trips visible to everyone
CREATE POLICY "Public trips viewable"
  ON public.trips FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Riders can manage own trips"
  ON public.trips FOR ALL
  TO authenticated
  USING (auth.uid() = rider_id);

-- Orders: Visible to the rider or passenger
CREATE POLICY "Orders visible to involved parties"
  ON public.orders FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id OR 
    auth.uid() IN (SELECT rider_id FROM public.trips WHERE id = orders.trip_id)
  );

CREATE POLICY "Passengers can insert orders"
  ON public.orders FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Messages: Visible only to members of the order
CREATE POLICY "Messages visible to order participants"
  ON public.messages FOR SELECT
  TO authenticated
  USING (
    auth.uid() IN (
      SELECT o.user_id FROM public.orders o WHERE o.id = messages.order_id
      UNION
      SELECT t.rider_id FROM public.orders o JOIN public.trips t ON t.id = o.trip_id WHERE o.id = messages.order_id
    )
  );

CREATE POLICY "Users can send messages to their order"
  ON public.messages FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = from_id);

-- Settings: Read-only for authenticated users
CREATE POLICY "Settings viewable by authenticated"
  ON public.settings FOR SELECT
  TO authenticated
  USING (true);
```

---

## 4. Complete Seed Dataset (SQL)

In Supabase SQL Editor, run the following SQL script to insert default system settings, demo accounts, vehicles, and active trips for testing:

```sql
-- ============================================================================
-- 1. SEED DEFAULT SYSTEM SETTINGS
-- ============================================================================
INSERT INTO public.settings (key, value) VALUES
    ('rider_fee_pct', '1.5'),
    ('passenger_fee_pct', '1.5'),
    ('max_ppk_rupees', '6'),
    ('parcel_rate_rupees_km', '1.5'),
    ('min_fare_rupees', '10'),
    ('match_radius_km', '2'),
    ('cancel_window_min', '60'),
    ('cancel_penalty_pct', '20')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- ============================================================================
-- 2. SEED DEMO USERS IN AUTH.USERS AND PUBLIC.PROFILES
-- Creates 3 verified riders, 1 passenger, and 1 admin
-- Note: Fixed UUIDs are used for predictable testing
-- ============================================================================
DO $$
DECLARE
    uid_rider1 UUID := 'a1111111-1111-1111-1111-111111111111';
    uid_rider2 UUID := 'a2222222-2222-2222-2222-222222222222';
    uid_rider3 UUID := 'a3333333-3333-3333-3333-333333333333';
    uid_passenger UUID := 'b1111111-1111-1111-1111-111111111111';
    uid_admin UUID := 'c1111111-1111-1111-1111-111111111111';
BEGIN
    -- Auth Users (Supabase GoTrue)
    INSERT INTO auth.users (id, instance_id, aud, role, email, phone, encrypted_password, phone_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    VALUES
        (uid_rider1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', NULL, '+919000000001', crypt('password123', gen_salt('bf')), NOW(), '{"provider":"phone","providers":["phone"]}'::jsonb, '{"name":"Ramesh Yadav","role":"rider"}'::jsonb, NOW(), NOW()),
        (uid_rider2, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', NULL, '+919000000002', crypt('password123', gen_salt('bf')), NOW(), '{"provider":"phone","providers":["phone"]}'::jsonb, '{"name":"Sunil Meena","role":"rider"}'::jsonb, NOW(), NOW()),
        (uid_rider3, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', NULL, '+919000000003', crypt('password123', gen_salt('bf')), NOW(), '{"provider":"phone","providers":["phone"]}'::jsonb, '{"name":"Mahesh Gurjar","role":"rider"}'::jsonb, NOW(), NOW()),
        (uid_passenger, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', NULL, '+919000000099', crypt('password123', gen_salt('bf')), NOW(), '{"provider":"phone","providers":["phone"]}'::jsonb, '{"name":"Amit Kumar","role":"passenger"}'::jsonb, NOW(), NOW()),
        (uid_admin, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', NULL, '+919887087343', crypt('LokeshYadav@631', gen_salt('bf')), NOW(), '{"provider":"phone","providers":["phone"]}'::jsonb, '{"name":"Lokesh Admin","role":"admin"}'::jsonb, NOW(), NOW())
    ON CONFLICT (id) DO NOTHING;

    -- Profiles (Synced data)
    INSERT INTO public.profiles (id, phone, name, role, kyc_status, rating_sum, rating_cnt)
    VALUES
        (uid_rider1, '+919000000001', 'Ramesh Yadav', 'rider', 'verified', 25, 5),
        (uid_rider2, '+919000000002', 'Sunil Meena', 'rider', 'verified', 19, 4),
        (uid_rider3, '+919000000003', 'Mahesh Gurjar', 'rider', 'verified', 30, 6),
        (uid_passenger, '+919000000099', 'Amit Kumar', 'passenger', 'none', 0, 0),
        (uid_admin, '+919887087343', 'Lokesh Admin', 'admin', 'verified', 0, 0)
    ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        role = EXCLUDED.role,
        kyc_status = EXCLUDED.kyc_status;

    -- ========================================================================
    -- 3. SEED VERIFIED VEHICLES
    -- ========================================================================
    INSERT INTO public.vehicles (id, user_id, type, reg_no, model, licence_no, status)
    VALUES
        (101, uid_rider1, 'bike', 'RJ02AB1234', 'Hero Splendor Plus', 'RJ0220200001234', 'verified'),
        (102, uid_rider2, 'bike', 'RJ02CD5678', 'Honda Shine 125', 'RJ0220210005678', 'verified'),
        (103, uid_rider3, 'bike', 'RJ02EF9012', 'Bajaj Pulsar 150', 'RJ0220190009012', 'verified')
    ON CONFLICT (id) DO NOTHING;

    -- ========================================================================
    -- 4. SEED SAMPLE ACTIVE & SCHEDULED TRIPS (Alwar Pilot Routes)
    -- ========================================================================
    INSERT INTO public.trips (
        id, rider_id, vehicle_id, src_name, src_lat, src_lng, dst_name, dst_lat, dst_lng,
        route_json, depart_at, seats, seats_left, parcel_kg, parcel_left, ppk, status, last_lat, last_lng
    )
    VALUES
        -- Trip 1: Alwar -> Behror (Departure in 2 hours)
        (
            201, uid_rider1, 101,
            'Alwar', 27.5665, 76.6100,
            'Behror', 27.8880, 76.2760,
            '[[27.5665, 76.61], [27.7, 76.45], [27.888, 76.276]]'::jsonb,
            NOW() + INTERVAL '2 hours', 1, 1, 10.0, 10.0, 200, 'scheduled', 27.5665, 76.6100
        ),
        -- Trip 2: Alwar -> Tijara (Ongoing right now)
        (
            202, uid_rider2, 102,
            'Alwar', 27.5665, 76.6100,
            'Tijara', 27.9400, 76.8600,
            '[[27.5665, 76.61], [27.75, 76.73], [27.94, 76.86]]'::jsonb,
            NOW() - INTERVAL '30 minutes', 1, 0, 10.0, 5.0, 200, 'ongoing', 27.7500, 76.7300
        ),
        -- Trip 3: Rajgarh -> Alwar (Scheduled tomorrow)
        (
            203, uid_rider3, 103,
            'Rajgarh', 27.2400, 76.6200,
            'Alwar', 27.5665, 76.6100,
            '[[27.24, 76.62], [27.4, 76.615], [27.5665, 76.61]]'::jsonb,
            NOW() + INTERVAL '1 day', 2, 2, 15.0, 15.0, 200, 'scheduled', 27.2400, 76.6200
        )
    ON CONFLICT (id) DO NOTHING;

    -- ========================================================================
    -- 5. SEED SAMPLE ORDER & CHAT MESSAGE
    -- ========================================================================
    INSERT INTO public.orders (
        id, kind, trip_id, user_id, pickup_name, pickup_lat, pickup_lng, drop_name, drop_lat, drop_lng,
        distance_km, seats, fare, pfee, rfee, pay_mode, pay_status, status, pickup_otp, delivery_otp
    )
    VALUES
        (
            301, 'ride', 202, uid_passenger,
            'Alwar Old Bus Stand', 27.5670, 76.6110,
            'Kishangarh Bas', 27.8100, 76.8000,
            32.5, 1, 6500, 100, 100, 'cash', 'unpaid', 'ongoing', '4912', NULL
        )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.messages (order_id, from_id, body)
    VALUES
        (301, uid_passenger, 'Bhaiya, main bus stand ke gate no. 2 par khada hoon.'),
        (301, uid_rider2, 'Haan bhai, 5 minute me pahunch raha hoon, Splendor bike hai.')
    ON CONFLICT DO NOTHING;

END $$;
```

---

## 5. Configuring Phone OTP Authentication

Supabase Auth uses its internal GoTrue engine. Phone numbers must strictly follow **E.164 international standard format** (`+[country code][number]`, for example: `+919887087343`).

### 5.1 Enable Phone Provider in Dashboard
1. Open the Supabase Dashboard.
2. Navigate to **Authentication** > **Providers** (left sidebar).
3. Scroll down and click **Phone**.
4. Toggle **Enable Phone Provider** to **ON**.
5. Choose your SMS provider:
   - For free development & testing, choose **Twilio** or keep the default and configure test numbers below.

---

### 5.2 Setting Up Test Phone Numbers & Fixed OTPs (Free / Local Dev)
You do **not** need to pay for an SMS gateway during development. Supabase lets you define test phone numbers with fixed OTP codes:

1. In Supabase Dashboard, go to **Authentication** > **Providers** > **Phone**.
2. Scroll to the **Test Phone Numbers** section.
3. Click **Add Phone Number**:
   - Phone Number: `+919000000001`
   - Fixed OTP: `123456`
4. Add another for your Admin:
   - Phone Number: `+919887087343`
   - Fixed OTP: `654321`
5. Click **Save**.

Now, whenever you request an OTP for `+919000000001`, Supabase accepts `123456` immediately without sending any real SMS or incurring any charges!

---

### 5.3 Production SMS Gateways

#### Option A: Twilio
1. Sign up on [Twilio](https://www.twilio.com) and get an Account SID, Auth Token, and Twilio Phone Number.
2. In Supabase Dashboard > **Authentication** > **Providers** > **Phone**:
   - Select **Twilio**.
   - Paste **Account SID**, **Auth Token**, and **Twilio Phone Number** (or Message Service SID).
   - Click **Save**.

#### Option B: Indian SMS Providers (MSG91 / Fast2SMS with DLT compliance)
Because India requires DLT registration for SMS templates, you can use a **Supabase Send SMS Hook** (using Supabase Edge Functions):
1. In Supabase Dashboard, go to **Authentication** > **Hooks**.
2. Enable **Send SMS Hook**.
3. Point to a Supabase Edge function that calls MSG91 Flow API:
```typescript
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

serve(async (req) => {
  const { user, sms } = await req.json();
  const phone = user.phone.replace("+91", "");
  const otp = sms.otp;

  // Call MSG91 API
  await fetch("https://control.msg91.com/api/v5/flow/", {
    method: "POST",
    headers: {
      authkey: Deno.env.get("MSG91_AUTH_KEY")!,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      template_id: Deno.env.get("MSG91_TEMPLATE_ID")!,
      recipients: [{ mobiles: `91${phone}`, otp }],
    }),
  });

  return new Response(JSON.stringify({ message: "SMS sent successfully" }), {
    headers: { "Content-Type": "application/json" },
  });
});
```

---

## 6. Code Implementation: Backend & Frontend

### 6.1 Node.js Backend Integration

Install the official Supabase JavaScript SDK:
```bash
npm install @supabase/supabase-js
```

Create a client module `src/supabase.js`:
```javascript
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
}

// Admin client with full privileges (service_role)
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});
```

#### Authentication Endpoints in Node.js
Here is how to implement the Send OTP and Verify OTP endpoints using the Supabase SDK:

```javascript
import { supabaseAdmin } from './supabase.js';

/**
 * 1. SEND OTP ENDPOINT
 * POST /api/auth/otp
 * Body: { "phone": "9887087343" }
 */
export async function handleSendOtp(req, res) {
  try {
    let { phone } = req.body;
    // Format to E.164 format (+91 for India)
    const formattedPhone = phone.startsWith('+') ? phone : `+91${phone.replace(/\D/g, '')}`;

    const { error } = await supabaseAdmin.auth.signInWithOtp({
      phone: formattedPhone,
      options: {
        shouldCreateUser: true, // creates auth.users record if not present
      },
    });

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    return res.json({ ok: true, message: 'OTP sent successfully' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

/**
 * 2. VERIFY OTP ENDPOINT
 * POST /api/auth/verify
 * Body: { "phone": "9887087343", "code": "123456" }
 */
export async function handleVerifyOtp(req, res) {
  try {
    let { phone, code, role = 'passenger', name } = req.body;
    const formattedPhone = phone.startsWith('+') ? phone : `+91${phone.replace(/\D/g, '')}`;

    // Verify OTP with Supabase Auth
    const { data, error } = await supabaseAdmin.auth.verifyOtp({
      phone: formattedPhone,
      token: code,
      type: 'sms',
    });

    if (error || !data.session) {
      return res.status(401).json({ error: error?.message || 'Invalid or expired OTP' });
    }

    const userId = data.user.id;

    // Fetch or update user profile
    let { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (!profile) {
      const { data: newProfile } = await supabaseAdmin
        .from('profiles')
        .insert({ id: userId, phone: formattedPhone, role, name: name || '' })
        .select()
        .single();
      profile = newProfile;
    }

    if (profile.blocked) {
      return res.status(403).json({ error: 'Account blocked. Contact support.' });
    }

    // Return the Supabase JWT access token and user info
    return res.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      user: profile,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

/**
 * 3. SUPABASE JWT AUTHENTICATION MIDDLEWARE
 */
export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid authorization header' });
  }

  const token = authHeader.split(' ')[1];
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

  if (error || !user) {
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }

  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  req.user = profile;
  next();
}
```

---

### 6.2 Frontend Client Integration (Vanilla JS / Web)

You can call Supabase directly from browser JavaScript using the CDN bundle:

#### Add CDN in `index.html`:
```html
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
```

#### Browser JavaScript (`app.js`):
```javascript
const SUPABASE_URL = "https://your-project-ref.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...";

// Initialize Supabase Client
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// 1. Send OTP function
async function sendOtp(phoneInput) {
  const phone = phoneInput.startsWith('+91') ? phoneInput : `+91${phoneInput.replace(/\D/g, '')}`;
  
  const { data, error } = await supabase.auth.signInWithOtp({
    phone: phone,
    options: {
      channel: 'sms'
    }
  });

  if (error) {
    alert("Error sending OTP: " + error.message);
    return false;
  }
  alert("OTP sent to " + phone);
  return true;
}

// 2. Verify OTP function
async function verifyOtp(phoneInput, otpCode) {
  const phone = phoneInput.startsWith('+91') ? phoneInput : `+91${phoneInput.replace(/\D/g, '')}`;

  const { data, error } = await supabase.auth.verifyOtp({
    phone: phone,
    token: otpCode,
    type: 'sms',
  });

  if (error) {
    alert("Verification failed: " + error.message);
    return null;
  }

  // Session & Access Token are automatically saved by the client
  console.log("Logged in user:", data.user);
  localStorage.setItem('supabase_token', data.session.access_token);
  return data.user;
}

// 3. Query Trips directly from Frontend (leveraging RLS)
async function getScheduledTrips() {
  const { data: trips, error } = await supabase
    .from('trips')
    .select('*, vehicles(reg_no, model), profiles(name, rating_sum, rating_cnt)')
    .eq('status', 'scheduled')
    .order('depart_at', { ascending: true });

  if (error) {
    console.error("Error fetching trips:", error);
    return [];
  }
  return trips;
}
```

---

## 7. Storage Buckets for KYC & Vehicle Photos

To store KYC identity documents, vehicle RC copies, and parcel photos:

1. In Supabase Dashboard, click **Storage** in the sidebar.
2. Click **New bucket**:
   - Bucket name: `documents`
   - Public bucket: **OFF** (KYC documents must remain private for privacy/compliance).
3. Click **New bucket** again:
   - Bucket name: `public-media`
   - Public bucket: **ON** (For profile avatars and vehicle photos).
4. Run this SQL in the SQL Editor to allow authenticated uploads:
```sql
-- Allow users to upload to documents bucket
CREATE POLICY "Users can upload their own KYC docs"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'documents' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Allow users to read their own KYC docs
CREATE POLICY "Users can read own KYC docs"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'documents' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Allow public read of avatars and vehicle photos
CREATE POLICY "Public media is accessible to all"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'public-media');
```

---

## 8. Realtime Setup (Live GPS & In-App Chat)

Supabase Realtime provides live WebSocket streams on database updates without managing your own socket server.

### 8.1 Enable Realtime in Supabase
1. In Supabase Dashboard, go to **Database** > **Replication**.
2. In the `Source` section, click on the **0 tables** link under Supabase Realtime.
3. Toggle ON the switches for:
   - `trips` (to receive live rider latitude/longitude updates)
   - `messages` (for instant in-app chat)
   - `orders` (for instant status updates: accepted, pickup, completed)

### 8.2 Subscribe to Live GPS Location (Client Code)
```javascript
// Rider posts location update:
async function updateRiderLocation(tripId, lat, lng) {
  await supabase
    .from('trips')
    .update({ last_lat: lat, last_lng: lng, last_ts: new Date().toISOString() })
    .eq('id', tripId);
}

// Passenger listens to rider's moving marker in real-time:
function listenToRiderLiveLocation(tripId, onPositionUpdate) {
  return supabase
    .channel(`trip-tracking-${tripId}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` },
      (payload) => {
        const { last_lat, last_lng, status } = payload.new;
        onPositionUpdate({ lat: last_lat, lng: last_lng, status });
      }
    )
    .subscribe();
}
```

---

## 9. Step-by-Step Testing & Verification

### Step 9.1: Verify Database & Seed Data
Run this SQL query in the Supabase SQL Editor:
```sql
SELECT 
    (SELECT COUNT(*) FROM auth.users) as auth_users_count,
    (SELECT COUNT(*) FROM public.profiles) as profiles_count,
    (SELECT COUNT(*) FROM public.vehicles) as vehicles_count,
    (SELECT COUNT(*) FROM public.trips) as trips_count,
    (SELECT COUNT(*) FROM public.settings) as settings_count;
```
Expected result: `auth_users_count >= 5`, `profiles_count >= 5`, `vehicles_count >= 3`, `trips_count >= 3`, `settings_count = 8`.

### Step 9.2: Test OTP with cURL
Test requesting an OTP for a pre-configured test phone number:

```bash
# 1. Request OTP
curl -X POST 'https://<your-project-ref>.supabase.co/auth/v1/otp' \
-H "apikey: <your-anon-key>" \
-H "Content-Type: application/json" \
-d '{
  "phone": "+919000000001"
}'
```

```bash
# 2. Verify OTP with test code 123456
curl -X POST 'https://<your-project-ref>.supabase.co/auth/v1/verify' \
-H "apikey: <your-anon-key>" \
-H "Content-Type: application/json" \
-d '{
  "type": "sms",
  "phone": "+919000000001",
  "token": "123456"
}'
```
You should receive a `200 OK` response containing `access_token` and the user's UUID.

---

## 10. Troubleshooting & Common Pitfalls

| Issue | Cause | Fix |
| :--- | :--- | :--- |
| **"Invalid phone number" error (422)** | Phone number is not in E.164 format. | Always prefix standard 10-digit Indian numbers with `+91` (e.g. `+919887087343`). |
| **"SMS provider not configured"** | Attempting to send OTP to an unlisted phone number without setting up an SMS gateway. | Add the phone number under **Test Phone Numbers** in the Supabase Dashboard, or configure Twilio/MessageBird. |
| **Query returns empty array `[]` on client** | Row Level Security (RLS) is enabled, but no matching policy allows `SELECT`. | Check that the table has an appropriate `SELECT` policy for `authenticated` or `public` role. |
| **"new row violates row-level security policy"** | Attempting to insert or update a row where `auth.uid()` does not match `user_id`. | Verify that user is signed in with a valid access token and the foreign key matches `auth.uid()`. |
| **Admin service role key exposed** | Using `service_role` key in frontend JavaScript. | **Never expose `service_role` in frontend files.** Use only `anon_key` in the browser, and keep `service_role` in your Node.js backend environment variables. |
