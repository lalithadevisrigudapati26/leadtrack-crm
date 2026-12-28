-- LeadTrack CRM - Seed Data (2 DOs, 5 Agents, 18 Realistic Leads, Targets, Meetings)
-- Note: For a live Supabase project, create Auth users first (via Dashboard or scripts/seed-supabase.mjs),
-- then match their auth.users IDs in public.profiles. Below uses deterministic UUIDs matching scripts/seed-supabase.mjs.

INSERT INTO public.teams (id, name, region) VALUES
  ('11111111-1111-4111-8111-111111111101', 'Emerald North Division', 'North & NCR'),
  ('11111111-1111-4111-8111-111111111102', 'Apex South Division', 'South & Bengaluru')
ON CONFLICT (id) DO NOTHING;

-- Profiles (only run after corresponding auth.users rows exist, e.g. via scripts/seed-supabase.mjs)
-- Master Admin: admin@leadtrack.demo (00000000-0000-4000-8000-000000000001)
-- DO 1: priya.nair@leadtrack.demo (00000000-0000-4000-8000-000000000011)
-- DO 2: rohan.kulkarni@leadtrack.demo (00000000-0000-4000-8000-000000000012)
-- Agent 1 (North): aarav.sharma@leadtrack.demo (00000000-0000-4000-8000-000000000021)
-- Agent 2 (North): meera.iyer@leadtrack.demo (00000000-0000-4000-8000-000000000022)
-- Agent 3 (North): kabir.verma@leadtrack.demo (00000000-0000-4000-8000-000000000023)
-- Agent 4 (South): ananya.rao@leadtrack.demo (00000000-0000-4000-8000-000000000024)
-- Agent 5 (South): vikram.menon@leadtrack.demo (00000000-0000-4000-8000-000000000025)
