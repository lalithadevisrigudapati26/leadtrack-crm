# LeadTrack CRM

Premium emerald-green SaaS CRM built for the **Bluconn Internship Round 2** project. Designed for insurance divisions with strict **Master Admin**, **Development Officer (DO)**, and **Agent** isolation.

## Tech Stack
- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (`strict: true`), Tailwind CSS, Recharts, Lucide Icons
- **Backend / Database:** Supabase Auth + PostgreSQL + Row Level Security (RLS) (with an explicit, honest **Local Demo Mode** fallback when env vars are omitted)
- **Validation:** Zod
- **PWA:** Web App Manifest (`/manifest.json`), SVG icons, and safe network-first Service Worker (`/sw.js`)
- **Hosting:** Vercel

## Key Features
- **Priority 1:** Invite-only login (no public signup), 3 roles with dedicated dashboards, full Leads CRUD, 8-stage pipeline (`New → Contacted → Met → Canvassing → DO Meeting → Proposal Submitted → Policy Issued / Lost`), stage history audit timeline, monthly targets vs actual (**actual premium strictly counts only `Policy Issued` policies**), cross-DO isolation, responsive desktop & mobile design.
- **Priority 2:** Meeting requests with DO approve/reject/complete workflow, stale lead detection (14+ days of inactivity), search & multi-filter toolbar, CSV formula-safe export, and atomic agent deactivation & same-DO lead reassignment.
- **Priority 3:** Installable PWA and complete Supabase/Vercel deployment guide (`DEPLOYMENT.md`).

## Quick Start (Local)
```bash
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000). Without `.env.local` Supabase credentials, the app launches in clearly labeled **Local Demo Mode** with 2 DOs, 5 agents, 18 realistic leads (including 4 stale leads), targets, and meeting requests.

## Verification Commands
```bash
npm run typecheck
npm run test:rules
npm run build
```

## Production Setup
See [`DEPLOYMENT.md`](./DEPLOYMENT.md) for Supabase SQL migration (`supabase/migrations/001_initial_schema.sql`), Auth seeding (`scripts/seed-supabase.mjs`), and Vercel deployment steps.
