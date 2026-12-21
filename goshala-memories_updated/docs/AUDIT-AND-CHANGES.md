# Audit and change report (December 2026)

## 1. Original architecture (audited)
Next.js 15 App Router + Supabase (Auth, Postgres, Storage). Routes: /login, /register, /visits. Staff sign in with a Staff ID or email (Supabase Auth); roles live in `staff_profiles` and are enforced by row-level security. Database: `visits`, `visit_phones`, `record_photos`, `consent_audit_log`, `photo_albums`, `access_attempts`; functions `notify_cameraman`, `ack_cameraman_notice`, `mark_not_taken`, `change_consent`; private bucket `record-photos`.
**Note:** the "Phase 1b / 002_update.sql" script mentioned in the brief was NOT supplied to me. `migrations/002_phase1b.sql` is a new script written from the business rules in the brief. If you have your own script, send it and I will reconcile the two.

## 2. Issues found
- Several SECURITY DEFINER functions use `search_path = public` (older code). Mitigated in 002 by revoking CREATE on the public schema from non-owners. Not rewritten, to avoid changing working behaviour.
- No server-side rule for duplicate phone numbers; registration was two separate inserts (a visit could be saved without its phone).
- Phone numbers were only checked by the app, not the database.
- Login pages' images were once blocked by the sign-in guard (fixed earlier). No rate limiting on the public side yet (public portal not built).
- No ESLint config and no automated tests existed in the repository.

## 3. What was implemented
**Database (migrations/002_phase1b.sql, additive):** `normalize_phone`, `register_visit` (atomic; 7-day duplicate block; admin-only override with a required reason; advisory lock per phone number so simultaneous requests are serialised), `lookup_returning_visitor` (name, city, member count, last visit, status only), `dashboard_stats` (real counts only), bilingual Hindi/English messages, indexes, photo bucket set to private / 5 MB / jpeg-png-webp, ASCII-only storage paths, execute rights limited to signed-in staff. **Optional** `003_lockdown_direct_inserts.sql` makes `register_visit` the only way to create a visit.
**Website:** sidebar (desktop) and bottom tab bar (mobile); dashboard with real statistics, a 7-day chart, recent registrations, animated counters; registration with returning-visitor banner, 7-day warning, admin override, inline phone validation, bilingual errors, double-submit protection; Visitors list with search, consent filter, sorting, pagination; loading skeletons; redesigned sign-in page using the official Gomata photograph, logo and Gurudev's authentic photograph. Animations are CSS only (no new dependency) and switch off for people who prefer reduced motion.

## 4. Test status (what was actually run)
| Item | Status |
|---|---|
| New database rules: 60 checks on a real PostgreSQL engine (pglite, stubbed Supabase auth) incl. phone formats, 7-day window edges (6d23h blocked / 7d1h allowed), override rules, nothing saved on failure, lookup field limits, dashboard scope, storage rules, 002 run twice, 003 | **Passed** (`tests/sql/phase1b.test.mjs`) |
| Earlier 45 database checks re-run with 002 applied (regression) | **Passed** (46/46 incl. the 002 step) |
| TypeScript check | **Passed** |
| Production build | **Passed** (Google font replaced in the sandbox because it has no internet access; Vercel/your PC can reach it) |
| Routes: /login 200; brand images 200; /, /dashboard, /register, /visits redirect to /login when signed out | **Passed** |
| Signed-in screens (dashboard, registration flow, visitors list) against a real Supabase project | **NOT tested** |
| Two simultaneous registrations of the same number (true parallel connections) | **NOT tested** (design uses a lock; the test engine is single-connection) |
| Phone/tablet layout, keyboard and screen-reader audit, colour-contrast tool, voice typing, camera | **NOT tested** |
| Lint | **NOT run** (no ESLint configuration in the project) |
| Vercel deployment | **NOT done** |

## 5. Database changes actually executed on your live database
**None.** Nothing was run on production. `002_phase1b.sql` is prepared and requires your approval to run.

## 6. Order to apply
1. Run `002_phase1b.sql` in the Supabase SQL Editor (safe: additive; the CURRENT website keeps working).
2. Upload the new zip contents to GitHub (delete the old `app/register` and `app/visits` folders first). Vercel redeploys.
3. Test: sign in, register a family, repeat the same number (blocked), check the dashboard.
4. Only after step 3 works: optionally run `003_lockdown_direct_inserts.sql`.

## 7. Not done / remaining
Staff-activity report and date-range reports; breadcrumbs; modals; column-sortable tables; Hindi for every screen label (core registration labels and all registration errors are bilingual); cameraman acknowledge / status-4 / Drive-album screens; admin approval screen; public visitor portal with QR; Google Sheets sync; rate limiting. The AI-named "Gemini_Generated_Image" Gurudev file was not used (authentic photographs only; it is also only 612 x 408 pixels).
