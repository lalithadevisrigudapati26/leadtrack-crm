-- Migration 004: Add optional 'area' column on public.leads for TC21 Area filter
-- Safe to run on an existing LeadTrack Supabase database.

ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS area text;

CREATE INDEX IF NOT EXISTS idx_leads_area ON public.leads (area);
