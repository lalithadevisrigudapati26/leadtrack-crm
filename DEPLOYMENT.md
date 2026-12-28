# LeadTrack CRM — Deployment Guide (Supabase + Vercel)

This guide walks you through moving LeadTrack from **Local Demo Mode** to a live production deployment backed by **Supabase Auth**, **PostgreSQL Row Level Security (RLS)**, and **Vercel**.

---

## 1. Create a Supabase Project

1. Go to [https://supabase.com](https://supabase.com) and create a new project.
2. In **Project Settings → API**, copy:
   - **Project URL** (`NEXT_PUBLIC_SUPABASE_URL`)
   - **anon / public key** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - **service_role / secret key** (`SUPABASE_SERVICE_ROLE_KEY`) — **keep this strictly server-side!**
3. In **Authentication → Providers → Email**, keep **Email** enabled and **disable "Enable Sign Ups"** (LeadTrack is invite-only with no public registration).

---

## 2. Run the Database Schema & RLS Migrations

Open **SQL Editor** in your Supabase Dashboard and follow the path that matches your database:

### Option A — Fresh Database Setup
Run [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
It already contains the complete schema, including:
- `teams`, `profiles`, `leads` (with `area` column & `idx_leads_area`), `lead_stage_history` (with `event_type` for `stage_change`, `reassignment`, and `note`), `monthly_targets`, and `meeting_requests` (with `'rescheduled'` status)
- Normalized duplicate phone uniqueness per DO team (`normalize_phone()` + `leads_team_phone_norm_uidx`)
- Integrity triggers (`validate_lead_integrity`, `record_lead_stage_history`)
- Strict PostgreSQL RLS policies for **Agent**, **DO**, and **Master Admin**
- Atomic `deactivate_and_reassign_agent()` RPC (logs explicit `'reassignment'` audit rows and reassigns `'pending'`, `'approved'`, and `'rescheduled'` meetings)

### Option B — Upgrading an Existing Database
All additive migrations are idempotent (`IF NOT EXISTS`) and safe to run **in numeric order**:
1. [`supabase/migrations/002_duplicate_phone_index.sql`](./supabase/migrations/002_duplicate_phone_index.sql) — Adds `normalize_phone()` and unique index `leads_team_phone_norm_uidx` (TC13).
2. [`supabase/migrations/003_meeting_rescheduled_status.sql`](./supabase/migrations/003_meeting_rescheduled_status.sql) — Adds `'rescheduled'` to `public.meeting_status` enum (TC18).
3. [`supabase/migrations/004_lead_area_column.sql`](./supabase/migrations/004_lead_area_column.sql) — Adds `area` column and `idx_leads_area` on `public.leads` (TC21).
4. [`supabase/migrations/005_reassignment_audit_and_rescheduled_meetings.sql`](./supabase/migrations/005_reassignment_audit_and_rescheduled_meetings.sql) — Adds `event_type` (`stage_change` / `reassignment` / `note`), allows nullable `to_stage` for non-stage events, updates stage history trigger, and updates `deactivate_and_reassign_agent()` to log reassignment audit entries and reassign `'rescheduled'` meetings.
5. [`supabase/migrations/006_manual_reassignment_trigger.sql`](./supabase/migrations/006_manual_reassignment_trigger.sql) — Moves **all** reassignment auditing into `trg_leads_stage_history` (covers manual `PATCH /api/leads/[id]` and deactivation RPC via transaction-local `leadtrack.reassign_reason`), preventing duplicate audit entries.

---

## 2b. Recommended Production Rate Limiting (No In-Memory Limiter)

LeadTrack intentionally avoids an in-memory rate limiter (which resets per serverless instance and gives false protection on Vercel). Use layered edge/platform controls in production:
1. **Supabase Auth built-in rate limits** (automatically protect login & password endpoints once Supabase is connected).
2. **Vercel Firewall / WAF Rate Limiting** on `/api/auth/login` (e.g., 10 requests/min per IP) and `/api/*` mutations (e.g., 60 requests/min per IP) — requires no Redis credentials.
3. **Optional Distributed App-Level Limiter:** If you later provision Redis (e.g., Upstash Redis), add `@upstash/ratelimit` sliding-window checks keyed by `IP` for login and `user.id` for authenticated mutations (`POST/PATCH/DELETE`).

---

## 3. Configure Environment Variables Locally

Create `.env.local` from `.env.example`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-server-only-service-role-key
```

> **Security Rule:** Never prefix `SUPABASE_SERVICE_ROLE_KEY` with `NEXT_PUBLIC_` and never commit `.env.local` to Git.

---

## 4. Seed Demo Users & Realistic Leads into Supabase

Run the server-side seed script:

```bash
npm run seed:supabase
```

Default credentials created for testing (change passwords in production!):

| Role | Name | Email | Division |
|------|------|-------|----------|
| Master Admin | Siddharth Malhotra | `admin@leadtrack.demo` | All Divisions |
| DO | Priya Nair | `priya.nair@leadtrack.demo` | Emerald North Division |
| DO | Rohan Kulkarni | `rohan.kulkarni@leadtrack.demo` | Apex South Division |
| Agent | Aarav Sharma | `aarav.sharma@leadtrack.demo` | Emerald North Division |
| Agent | Meera Iyer | `meera.iyer@leadtrack.demo` | Emerald North Division |
| Agent | Kabir Verma | `kabir.verma@leadtrack.demo` | Emerald North Division |
| Agent | Ananya Rao | `ananya.rao@leadtrack.demo` | Apex South Division |
| Agent | Vikram Menon | `vikram.menon@leadtrack.demo` | Apex South Division |

Default password: `LeadTrack@2026` (or override via `SEED_DEFAULT_PASSWORD`).

---

## 5. Deploy to Vercel

1. Push this repository to GitHub (confirm `.env.local` and `.demo-data.json` are git-ignored).
2. Import the repo in [https://vercel.com](https://vercel.com).
3. Add the **Environment Variables** in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side secret)
4. Deploy! Vercel automatically builds Next.js App Router, enables HTTPS, and serves `/manifest.json` + `/sw.js` so LeadTrack is installable as a PWA on desktop and mobile.

---

## 6. Post-Deployment Verification Checklist

- [ ] Login screen has no public signup link.
- [ ] Top header badge switches from **Demo Mode** to **RLS Protected**.
- [ ] Sign in as `priya.nair@leadtrack.demo` (DO North) and confirm Apex South leads are not returned.
- [ ] Sign in as `aarav.sharma@leadtrack.demo` (Agent) and confirm `/team` shows **Restricted Area** and admin APIs return `403`.
- [ ] Move a lead to `Policy Issued` with an issued premium and verify Monthly Target actual updates.
- [ ] Test installing the PWA from Chrome/Edge address bar or iOS Safari "Add to Home Screen".
