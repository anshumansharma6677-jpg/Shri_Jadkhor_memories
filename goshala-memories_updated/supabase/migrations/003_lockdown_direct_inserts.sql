-- =====================================================================
-- Migration 003 (OPTIONAL, run only AFTER the new website is live and registration works)
-- Purpose : make register_visit() the ONLY way to create a visit, so the 7-day rule cannot be bypassed
--           and no partial visit can be saved by any other client.
-- Depends : 002_phase1b.sql and the updated website. Running it BEFORE the new website is live breaks
--           registration on the OLD website.
-- Rollback: grant insert on public.visits, public.visit_phones to authenticated;
-- =====================================================================
revoke insert on public.visits, public.visit_phones from authenticated;
