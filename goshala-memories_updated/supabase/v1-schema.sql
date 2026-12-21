-- Goshala Memories v1.0 schema. RUN ONCE in Supabase SQL Editor.
-- If the older Phase 1 tables exist, they are replaced: old TEST visits are deleted, staff accounts and roles are KEPT.
do $$ begin
  if to_regclass('public.staff_profiles') is not null then
    raise exception 'v1 schema is already installed. Do not run this file again.';
  end if;
  if to_regclass('public.profiles') is not null then
    create table _staff_backup as select id, full_name, role::text as role, active from public.profiles;
    drop table if exists activity_logs, visits, profiles cascade;
    drop type if exists app_role cascade;
    drop function if exists current_app_role() cascade;
  else
    create table _staff_backup (id uuid, full_name text, role text, active boolean);
  end if;
end $$;

create type staff_role      as enum ('admin', 'guide', 'cameraman');
create type consent_status  as enum ('SOCIAL_OK', 'PERSONAL_ONLY', 'REFUSED', 'NOT_TAKEN');
create type not_taken_reason as enum ('GUIDE_NOT_INFORMED', 'CAMERAMAN_ABSENT');
create type approval_status as enum ('PENDING', 'APPROVED', 'REJECTED');

create table staff_profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  full_name text not null, role staff_role not null,
  is_active boolean not null default true, created_at timestamptz not null default now()
);
create or replace function current_staff_role() returns staff_role
language sql stable security definer set search_path = public as $$
  select role from staff_profiles where id = auth.uid() and is_active $$;

create table visits (
  id uuid primary key default gen_random_uuid(),
  memory_code text unique,
  visitor_name text not null check (length(trim(visitor_name)) > 0),
  city text not null check (length(trim(city)) > 0),
  state text,
  member_count int check (member_count is null or member_count > 0),
  visited_at timestamptz not null default now(),
  registered_by uuid not null references staff_profiles(id),
  consent_status consent_status not null,
  consent_confirmed_at timestamptz not null,
  cameraman_notified_at timestamptz,
  cameraman_ack_at timestamptz,
  cameraman_ack_by uuid references staff_profiles(id),
  consent_before_not_taken consent_status check (consent_before_not_taken in ('SOCIAL_OK', 'PERSONAL_ONLY')),
  not_taken_reason not_taken_reason,
  not_taken_set_by uuid references staff_profiles(id),
  not_taken_set_at timestamptz,
  constraint code_for_photo_visits check (consent_status not in ('SOCIAL_OK', 'PERSONAL_ONLY') or memory_code is not null),
  constraint not_taken_fields check ((consent_status = 'NOT_TAKEN') = (not_taken_reason is not null)
       and (not_taken_reason is not null) = (not_taken_set_by is not null)
       and (not_taken_set_by is not null) = (not_taken_set_at is not null)
       and (not_taken_set_at is not null) = (consent_before_not_taken is not null))
);
create index visits_visited_at_idx on visits (visited_at);

create table visit_phones (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references visits(id),
  phone text not null check (phone ~ '^[0-9]{10,15}$'),
  phone_last4 text generated always as (right(phone, 4)) stored,
  owner_label text, is_primary boolean not null default false, created_at timestamptz not null default now()
);
create unique index one_primary_phone on visit_phones (visit_id) where is_primary;

create table record_photos (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references visits(id),
  storage_path text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  purpose text not null default 'VISIT_RECORD' check (purpose = 'VISIT_RECORD'),
  taken_by uuid not null default auth.uid() references staff_profiles(id),
  created_at timestamptz not null default now()
);

create table consent_audit_log (
  id bigint generated always as identity primary key,
  visit_id uuid not null references visits(id),
  old_status consent_status, new_status consent_status not null,
  changed_by uuid, note text, changed_at timestamptz not null default now()
);

create table photo_albums (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references visits(id),
  drive_folder_id text not null,
  uploaded_by uuid not null references staff_profiles(id),
  uploaded_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  confirm_name_match boolean not null, confirm_group_photo_match boolean not null,
  status_shown consent_status not null,
  approval approval_status not null default 'PENDING',
  approved_by uuid references staff_profiles(id), approved_at timestamptz,
  social_published_by uuid references staff_profiles(id), social_published_at timestamptz,
  constraint upload_confirmed check (confirm_name_match and confirm_group_photo_match)
);

create table access_attempts (
  id bigint generated always as identity primary key,
  step text not null check (step in ('CODE', 'LAST4')),
  code_tried text, visit_id uuid references visits(id), client_ip inet,
  success boolean not null, attempted_at timestamptz not null default now()
);
create index access_attempts_ip_idx on access_attempts (client_ip, attempted_at);

create or replace function generate_memory_code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare c text;
begin
  loop
    c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    c := substr(c, 1, 4) || '-' || substr(c, 5, 4) || '-' || substr(c, 9, 4);
    exit when not exists (select 1 from visits where memory_code = c);
  end loop;
  return c;
end $$;

create or replace function visits_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.memory_code := case when new.consent_status in ('SOCIAL_OK', 'PERSONAL_ONLY') then generate_memory_code() end;
  return new;
end $$;
create trigger trg_visits_before_insert before insert on visits for each row execute function visits_before_insert();

create or replace function visits_guard_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.visited_at is distinct from old.visited_at or new.registered_by is distinct from old.registered_by then
    raise exception 'visited_at and registered_by cannot be changed'; end if;
  if old.memory_code is not null and new.memory_code is distinct from old.memory_code then
    raise exception 'memory_code cannot be changed'; end if;
  if new.consent_status is distinct from old.consent_status and new.consent_status = 'SOCIAL_OK'
     and new.consent_confirmed_at is not distinct from old.consent_confirmed_at then
    raise exception 'Visitor must re-confirm before social media use is allowed'; end if;
  return new;
end $$;
create trigger trg_visits_guard_update before update on visits for each row execute function visits_guard_update();

create or replace function visits_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into consent_audit_log (visit_id, old_status, new_status, changed_by, note) values (new.id, null, new.consent_status, auth.uid(), 'registered');
  elsif new.consent_status is distinct from old.consent_status then
    insert into consent_audit_log (visit_id, old_status, new_status, changed_by, note)
    values (new.id, old.consent_status, new.consent_status, auth.uid(), coalesce(current_setting('app.consent_note', true), ''));
  end if;
  return new;
end $$;
create trigger trg_visits_audit after insert or update on visits for each row execute function visits_audit();

create or replace function record_photos_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare st consent_status;
begin
  select consent_status into st from visits where id = new.visit_id;
  if st is null then raise exception 'Visit not found'; end if;
  if st = 'REFUSED' then raise exception 'Visitor refused photography: no record photo allowed'; end if;
  return new;
end $$;
create trigger trg_record_photos_guard before insert on record_photos for each row execute function record_photos_guard();

create or replace function photo_albums_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare st consent_status;
begin
  select consent_status into st from visits where id = new.visit_id;
  if st is null or st not in ('SOCIAL_OK', 'PERSONAL_ONLY') then raise exception 'No album allowed for this consent status'; end if;
  new.status_shown := st; new.uploaded_by := auth.uid(); new.approval := 'PENDING';
  new.approved_by := null; new.approved_at := null; new.social_published_by := null; new.social_published_at := null;
  return new;
end $$;
create trigger trg_albums_before_insert before insert on photo_albums for each row execute function photo_albums_before_insert();

create or replace function photo_albums_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare st consent_status;
begin
  if current_staff_role() is distinct from 'admin' then raise exception 'Only admin can approve or publish'; end if;
  if new.approval is distinct from old.approval then new.approved_by := auth.uid(); new.approved_at := now(); end if;
  if new.social_published_at is not null and old.social_published_at is null then
    select consent_status into st from visits where id = new.visit_id;
    if st is distinct from 'SOCIAL_OK' or new.approval <> 'APPROVED' then
      raise exception 'Social media use needs status 1 and an approved album'; end if;
    new.social_published_by := auth.uid(); new.social_published_at := now();
  end if;
  return new;
end $$;
create trigger trg_albums_before_update before update on photo_albums for each row execute function photo_albums_before_update();

create or replace function notify_cameraman(p_visit uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update visits set cameraman_notified_at = now()
   where id = p_visit and cameraman_notified_at is null and consent_status in ('SOCIAL_OK', 'PERSONAL_ONLY')
     and (registered_by = auth.uid() or current_staff_role() = 'admin');
  if not found then raise exception 'Cannot notify: not your visit, already notified, or no photos wanted'; end if;
end $$;

create or replace function ack_cameraman_notice(p_visit uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_staff_role()::text, '') not in ('cameraman', 'admin') then raise exception 'Only cameraman or admin can acknowledge'; end if;
  update visits set cameraman_ack_at = now(), cameraman_ack_by = auth.uid()
   where id = p_visit and cameraman_notified_at is not null and cameraman_ack_at is null;
  if not found then raise exception 'No pending notice for this visit'; end if;
end $$;

create or replace function mark_not_taken(p_visit uuid, p_reason not_taken_reason) returns void
language plpgsql security definer set search_path = public as $$
declare v visits%rowtype;
begin
  if coalesce(current_staff_role()::text, '') not in ('cameraman', 'admin') then raise exception 'Only cameraman or admin can use status 4'; end if;
  select * into v from visits where id = p_visit for update;
  if not found then raise exception 'Visit not found'; end if;
  if v.consent_status not in ('SOCIAL_OK', 'PERSONAL_ONLY') then raise exception 'Status 4 applies only where photos were wanted'; end if;
  if p_reason = 'GUIDE_NOT_INFORMED' and v.cameraman_notified_at is not null then raise exception 'A notice was recorded: use CAMERAMAN_ABSENT'; end if;
  if p_reason = 'CAMERAMAN_ABSENT' and v.cameraman_notified_at is null then raise exception 'No notice was recorded: use GUIDE_NOT_INFORMED'; end if;
  perform set_config('app.consent_note', 'status 4: ' || p_reason::text, true);
  update visits set consent_before_not_taken = v.consent_status, consent_status = 'NOT_TAKEN',
         not_taken_reason = p_reason, not_taken_set_by = auth.uid(), not_taken_set_at = now() where id = p_visit;
end $$;

create or replace function change_consent(p_visit uuid, p_new consent_status, p_visitor_confirmed boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v visits%rowtype;
begin
  if current_staff_role() is distinct from 'admin' then raise exception 'Only admin can change consent'; end if;
  if p_new = 'NOT_TAKEN' then raise exception 'Use mark_not_taken for status 4'; end if;
  select * into v from visits where id = p_visit for update;
  if not found then raise exception 'Visit not found'; end if;
  if p_new = 'SOCIAL_OK' and v.consent_status <> 'SOCIAL_OK' and not coalesce(p_visitor_confirmed, false) then
    raise exception 'Visitor must re-confirm before social media use is allowed'; end if;
  perform set_config('app.consent_note', coalesce(p_note, ''), true);
  update visits set consent_status = p_new,
    consent_confirmed_at = case when p_visitor_confirmed then now() else consent_confirmed_at end,
    memory_code = coalesce(memory_code, case when p_new in ('SOCIAL_OK', 'PERSONAL_ONLY') then generate_memory_code() end),
    consent_before_not_taken = null, not_taken_reason = null, not_taken_set_by = null, not_taken_set_at = null
   where id = p_visit;
end $$;

create view v_pending_uploads as
select v.id as visit_id, v.memory_code, v.visitor_name, v.city, v.state, v.member_count,
       v.consent_status, v.visited_at, sp.full_name as guide_name,
       exists (select 1 from record_photos r where r.visit_id = v.id) as has_record_photo
  from visits v join staff_profiles sp on sp.id = v.registered_by
 where coalesce(current_staff_role()::text, '') in ('cameraman', 'admin')
   and v.consent_status in ('SOCIAL_OK', 'PERSONAL_ONLY')
   and not exists (select 1 from photo_albums a where a.visit_id = v.id);

alter table staff_profiles enable row level security;
alter table visits enable row level security;
alter table visit_phones enable row level security;
alter table record_photos enable row level security;
alter table consent_audit_log enable row level security;
alter table photo_albums enable row level security;
alter table access_attempts enable row level security;

create policy staff_select on staff_profiles for select to authenticated using (id = auth.uid() or current_staff_role() = 'admin');
create policy visits_select on visits for select to authenticated
  using (current_staff_role() = 'admin' or (registered_by = auth.uid() and visited_at > now() - interval '2 hours'));
create policy visits_insert on visits for insert to authenticated
  with check (current_staff_role() is not null and registered_by = auth.uid() and consent_status <> 'NOT_TAKEN');
create policy visits_update on visits for update to authenticated using (current_staff_role() = 'admin') with check (current_staff_role() = 'admin');
create policy phones_select on visit_phones for select to authenticated
  using (current_staff_role() = 'admin' or exists (select 1 from visits v where v.id = visit_id and v.registered_by = auth.uid() and v.visited_at > now() - interval '2 hours'));
create policy phones_insert on visit_phones for insert to authenticated
  with check (current_staff_role() = 'admin' or exists (select 1 from visits v where v.id = visit_id and v.registered_by = auth.uid() and v.visited_at > now() - interval '2 hours'));
create policy record_select on record_photos for select to authenticated
  using (coalesce(current_staff_role()::text, '') in ('cameraman', 'admin') or (taken_by = auth.uid() and created_at > now() - interval '2 hours'));
create policy record_insert on record_photos for insert to authenticated
  with check (taken_by = auth.uid() and (current_staff_role() = 'admin'
     or exists (select 1 from visits v where v.id = visit_id and v.registered_by = auth.uid() and v.visited_at > now() - interval '2 hours')
     or current_staff_role() = 'cameraman'));
create policy audit_select on consent_audit_log for select to authenticated using (current_staff_role() = 'admin');
create policy albums_select on photo_albums for select to authenticated using (coalesce(current_staff_role()::text, '') in ('cameraman', 'admin'));
create policy albums_insert on photo_albums for insert to authenticated with check (coalesce(current_staff_role()::text, '') in ('cameraman', 'admin'));
create policy albums_update on photo_albums for update to authenticated using (current_staff_role() = 'admin') with check (current_staff_role() = 'admin');

revoke all on all tables in schema public from anon;
grant select on staff_profiles, consent_audit_log, v_pending_uploads to authenticated;
grant select, insert, update on visits, photo_albums to authenticated;
grant select, insert on visit_phones, record_photos to authenticated;

-- ---- Additions (found while testing): schema access, function access, private photo bucket ----
grant usage on schema public to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function current_staff_role(), notify_cameraman(uuid), ack_cameraman_notice(uuid),
  mark_not_taken(uuid, not_taken_reason), change_consent(uuid, consent_status, boolean, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('record-photos', 'record-photos', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy record_photo_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'record-photos' and current_staff_role() is not null);
create policy record_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'record-photos' and coalesce(current_staff_role()::text, '') in ('cameraman', 'admin'));

-- keep existing staff accounts and roles
insert into staff_profiles (id, full_name, role, is_active)
  select id, full_name, role::staff_role, active from _staff_backup;
drop table _staff_backup;
