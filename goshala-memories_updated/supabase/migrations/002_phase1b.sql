-- =====================================================================
-- Migration 002: Phase 1b  (bilingual validation, phone normalisation, returning-visitor
--                lookup, 7-day duplicate block + admin override, atomic registration,
--                dashboard statistics, photo-bucket hardening)
-- Depends on : supabase/v1-schema.sql (must already be installed)
-- Safe while the CURRENT app is live: purely additive. Nothing is dropped except one storage
--   policy that is replaced (record_photo_upload) to add the ASCII-path rule.
-- Existing records, tables, staff accounts and roles are NOT touched.
-- Re-runnable: tested by running it twice (see docs/AUDIT-AND-CHANGES.md).
-- Rollback: drop the 5 new functions + new column (see bottom). Data is unaffected.
-- =====================================================================

-- 1. New optional column: why an admin allowed a repeat registration
alter table public.visits add column if not exists duplicate_override_reason text;

-- 2. Phone normalisation (single source of truth). Returns the 10-digit Indian mobile number or NULL.
--    Accepts: 9876543210 | 98765 43210 | +91 9876543210 | 09876543210 | 919876543210
create or replace function public.normalize_phone(p text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select case when d ~ '^[6-9][0-9]{9}$' then d end
  from (select case
          when length(x) = 12 and x like '91%' then substr(x, 3)
          when length(x) = 11 and x like '0%'  then substr(x, 2)
          else x end as d
        from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as x) a) b
$$;

create index if not exists visit_phones_norm_idx on public.visit_phones (public.normalize_phone(phone));
create index if not exists visit_phones_visit_idx on public.visit_phones (visit_id);

-- 3. Bilingual error helper
create or replace function public.reg_err(p_code text, p_en text, p_hi text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('ok', false, 'code', p_code, 'message_en', p_en, 'message_hi', p_hi)
$$;

-- 4. Returning-visitor lookup: staff only; returns ONLY name, city, member count, last visit, status.
create or replace function public.lookup_returning_visitor(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_phone text := public.normalize_phone(p_phone); r record;
begin
  if public.current_staff_role() is null then
    return public.reg_err('NOT_STAFF', 'Your account is not allowed to look up visitors.', 'आपका खाता आगंतुक खोजने के लिए अधिकृत नहीं है।');
  end if;
  if v_phone is null then
    return public.reg_err('INVALID_PHONE', 'Enter a valid 10-digit Indian mobile number.', 'कृपया सही 10 अंकों का मोबाइल नंबर लिखें।');
  end if;
  select v.visitor_name, v.city, v.member_count, v.visited_at into r
    from public.visit_phones ph join public.visits v on v.id = ph.visit_id
   where public.normalize_phone(ph.phone) = v_phone
   order by v.visited_at desc limit 1;
  if not found then return jsonb_build_object('ok', true, 'returning', false); end if;
  return jsonb_build_object('ok', true, 'returning', true, 'name', r.visitor_name, 'city', r.city,
    'member_count', r.member_count, 'last_visit_at', r.visited_at,
    'blocked_until', case when r.visited_at > now() - interval '7 days' then r.visited_at + interval '7 days' end);
end $$;

-- 5. Atomic registration. One call = one transaction: the visit AND its phone are saved together or not at all.
--    Same-phone registrations are serialised with an advisory lock, so two simultaneous requests cannot
--    both pass the 7-day check. (The app must use this function; see optional migration 003.)
create or replace function public.register_visit(
  p_name text, p_phone text, p_owner text, p_city text, p_state text, p_members int,
  p_consent public.consent_status, p_confirmed boolean,
  p_override boolean default false, p_override_reason text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role public.staff_role := public.current_staff_role();
  v_phone text := public.normalize_phone(p_phone);
  v_prev record; v_id uuid; v_code text; v_override boolean := false;
begin
  if v_role is null then
    return public.reg_err('NOT_STAFF', 'Your account is not allowed to register visitors.', 'आपका खाता पंजीकरण के लिए अधिकृत नहीं है।');
  end if;
  if length(trim(coalesce(p_name, ''))) < 2 then
    return public.reg_err('INVALID_NAME', 'Enter the visitor or family name.', 'कृपया आगंतुक या परिवार का नाम लिखें।');
  end if;
  if v_phone is null then
    return public.reg_err('INVALID_PHONE', 'Enter a valid 10-digit Indian mobile number.', 'कृपया सही 10 अंकों का मोबाइल नंबर लिखें।');
  end if;
  if length(trim(coalesce(p_city, ''))) < 1 then
    return public.reg_err('INVALID_CITY', 'Enter the city.', 'कृपया शहर का नाम लिखें।');
  end if;
  if p_members is not null and (p_members < 1 or p_members > 500) then
    return public.reg_err('INVALID_MEMBERS', 'Member count must be a whole number from 1 to 500.', 'सदस्यों की संख्या 1 से 500 के बीच होनी चाहिए।');
  end if;
  if p_consent is null or p_consent not in ('SOCIAL_OK', 'PERSONAL_ONLY', 'REFUSED') then
    return public.reg_err('INVALID_CONSENT', 'Choose the photograph option.', 'कृपया फोटो का विकल्प चुनें।');
  end if;
  if not coalesce(p_confirmed, false) then
    return public.reg_err('CONFIRM_REQUIRED', 'Confirm that the visitor saw and agreed to this choice.', 'कृपया पुष्टि करें कि आगंतुक ने यह विकल्प देखा और स्वीकार किया है।');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('goshala_phone:' || v_phone, 0));

  select v.visited_at into v_prev
    from public.visit_phones ph join public.visits v on v.id = ph.visit_id
   where public.normalize_phone(ph.phone) = v_phone and v.visited_at > now() - interval '7 days'
   order by v.visited_at desc limit 1;
  if found then
    if not coalesce(p_override, false) then
      return public.reg_err('DUPLICATE_PHONE', 'This mobile number was already registered in the last 7 days.', 'इस मोबाइल नंबर का पंजीकरण पिछले 7 दिनों में पहले ही हो चुका है।')
             || jsonb_build_object('blocked_until', v_prev.visited_at + interval '7 days');
    elsif v_role <> 'admin' then
      return public.reg_err('OVERRIDE_NOT_ALLOWED', 'Only an admin can override this restriction.', 'केवल एडमिन ही इस रोक को हटा सकता है।');
    elsif length(trim(coalesce(p_override_reason, ''))) < 5 then
      return public.reg_err('OVERRIDE_REASON_REQUIRED', 'Enter the reason for the override (at least 5 characters).', 'कृपया ओवरराइड का कारण लिखें (कम से कम 5 अक्षर)।');
    end if;
    v_override := true;
  end if;

  insert into public.visits (visitor_name, city, state, member_count, registered_by, consent_status,
                             consent_confirmed_at, duplicate_override_reason)
  values (trim(p_name), trim(p_city), nullif(trim(coalesce(p_state, '')), ''), p_members, auth.uid(), p_consent,
          now(), case when v_override then trim(p_override_reason) end)
  returning id, memory_code into v_id, v_code;

  insert into public.visit_phones (visit_id, phone, owner_label, is_primary)
  values (v_id, v_phone, nullif(trim(coalesce(p_owner, '')), ''), true);

  return jsonb_build_object('ok', true, 'visit_id', v_id, 'memory_code', v_code, 'override', v_override);
end $$;

-- 6. Dashboard statistics (real counts only). Admin and cameraman see everything; a guide sees own registrations.
create or replace function public.dashboard_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_role public.staff_role := public.current_staff_role();
  v_all boolean; v_today date := (now() at time zone 'Asia/Kolkata')::date; res jsonb;
begin
  if v_role is null then return jsonb_build_object('ok', false); end if;
  v_all := v_role in ('admin', 'cameraman');
  with scope as (select v.* from public.visits v where v_all or v.registered_by = auth.uid())
  select jsonb_build_object('ok', true, 'role', v_role,
    'total', (select count(*) from scope),
    'today', (select count(*) from scope where (visited_at at time zone 'Asia/Kolkata')::date = v_today),
    'returning', (select count(*) from scope s where exists (
        select 1 from public.visit_phones p1
          join public.visit_phones p2 on p2.visit_id <> p1.visit_id and public.normalize_phone(p2.phone) = public.normalize_phone(p1.phone)
          join public.visits v2 on v2.id = p2.visit_id
         where p1.visit_id = s.id and v2.visited_at < s.visited_at)),
    'pending_uploads', (select count(*) from scope s where s.consent_status in ('SOCIAL_OK', 'PERSONAL_ONLY')
        and not exists (select 1 from public.photo_albums a where a.visit_id = s.id)),
    'photos_7d', (select count(*) from public.record_photos r where r.created_at > now() - interval '7 days' and (v_all or r.taken_by = auth.uid())),
    'by_consent', (select coalesce(jsonb_object_agg(c.cs, c.n), '{}'::jsonb) from (select consent_status::text as cs, count(*) as n from scope group by 1) c),
    'daily', (select jsonb_agg(jsonb_build_object('day', d.day, 'count', coalesce(x.n, 0)) order by d.day)
                from (select v_today - g as day from generate_series(0, 6) g) d
                left join (select (visited_at at time zone 'Asia/Kolkata')::date as day, count(*) as n from scope group by 1) x on x.day = d.day),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.visitor_name, 'city', r.city, 'code', r.memory_code,
                 'at', r.visited_at, 'consent', r.consent_status) order by r.visited_at desc), '[]'::jsonb)
                from (select * from scope order by visited_at desc limit 5) r)
  ) into res;
  return res;
end $$;

-- 7. Function privileges: only signed-in staff may call the new functions; nobody else.
revoke all on function public.normalize_phone(text), public.reg_err(text, text, text),
  public.lookup_returning_visitor(text), public.dashboard_stats(),
  public.register_visit(text, text, text, text, text, int, public.consent_status, boolean, boolean, text) from public, anon;
grant execute on function public.normalize_phone(text), public.lookup_returning_visitor(text), public.dashboard_stats(),
  public.register_visit(text, text, text, text, text, int, public.consent_status, boolean, boolean, text) to authenticated;
-- Hardening: nobody but the owner can create objects in "public" (defence against search_path tricks in older SECURITY DEFINER functions).
revoke create on schema public from public, anon, authenticated;

-- 8. Photo bucket: private, 5 MB, images only, ASCII-only file names (REPLACES one storage policy).
update storage.buckets set public = false, file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'record-photos';
drop policy if exists record_photo_upload on storage.objects;
create policy record_photo_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'record-photos' and public.current_staff_role() is not null
              and name ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,200}$');

-- Verification queries (run after the migration):
--   select public.normalize_phone('+91 98765 43210');                 -- 9876543210
--   select id, public, file_size_limit from storage.buckets where id = 'record-photos';  -- false, 5242880
--   select proname from pg_proc where proname in ('register_visit','lookup_returning_visitor','dashboard_stats');
-- Rollback (data is not affected):
--   drop function public.register_visit(text,text,text,text,text,int,public.consent_status,boolean,boolean,text);
--   drop function public.lookup_returning_visitor(text); drop function public.dashboard_stats();
--   drop function public.reg_err(text,text,text); drop function public.normalize_phone(text) cascade;
