# Goshala Memories

See `docs/HANDOVER.md` for everything (roles, rules, what is built, what is not).

## Set up
1. Supabase: SQL Editor, paste `supabase/v1-schema.sql`, Run (once only).
2. Authentication: create staff users (Auto Confirm), turn off sign-ups, then add each person to `staff_profiles` with their role (admin, guide, cameraman).
3. Vercel: import this repo, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, deploy.

## Database order
`supabase/v1-schema.sql` (once), then `supabase/migrations/002_phase1b.sql`, then (optional, later) `003_lockdown_direct_inserts.sql`.

## Change things later
Wording: `config/terms.ts`. Look: `app/globals.css`. Server rules: `app/*/actions.ts`. Database: new SQL files only.
