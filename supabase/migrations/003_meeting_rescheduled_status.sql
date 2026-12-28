-- Migration 003: Add 'rescheduled' value to public.meeting_status enum (TC18)
-- Safe to run on an existing LeadTrack Supabase database.

ALTER TYPE public.meeting_status ADD VALUE IF NOT EXISTS 'rescheduled';
