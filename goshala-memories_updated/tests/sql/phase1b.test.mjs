// Run from the project folder:  npm i --no-save @electric-sql/pglite  &&  node tests/sql/phase1b.test.mjs
import { PGlite } from "@electric-sql/pglite"; import fs from "fs";
const R=new URL("../../supabase/", import.meta.url).pathname; const db=new PGlite(); let P=0,F=0;
const ok=(n,c)=>{c?P++:F++; console.log((c?"PASS ":"FAIL ")+n)};
const as=async u=>{await db.exec("reset role"); if(u) await db.exec(`select set_config('request.jwt.claim.sub','${u}',false); set role authenticated;`)};
const q=async s=>{try{const r=await db.query(s);return{ok:true,rows:r.rows}}catch(e){return{ok:false,err:e.message}}};
await db.exec(`create role authenticated; create role anon; create schema auth; create table auth.users(id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create schema storage; create table storage.buckets(id text primary key,name text,public boolean default false,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner uuid); alter table storage.objects enable row level security;
grant usage on schema auth, storage to authenticated; grant execute on function auth.uid() to authenticated; grant select,insert,delete on storage.objects to authenticated;`);
await db.exec(fs.readFileSync(R+"v1-schema.sql","utf8"));
const U={}; for(const e of["admin","guide","guide2","cam","none"]) U[e]=(await db.query(`insert into auth.users(email) values('${e}@x.com') returning id`)).rows[0].id;
await db.exec(`insert into staff_profiles(id,full_name,role) values('${U.admin}','Ansh','admin'),('${U.guide}','Shyam','guide'),('${U.guide2}','Manoj','guide'),('${U.cam}','Ujjwal','cameraman')`);
try{await db.exec(fs.readFileSync(R+"migrations/002_phase1b.sql","utf8"));ok("002 runs on top of v1 schema",true)}catch(e){ok("002: "+e.message,false)}
try{await db.exec(fs.readFileSync(R+"migrations/002_phase1b.sql","utf8"));ok("002 runs a SECOND time (idempotent)",true)}catch(e){ok("002 rerun: "+e.message,false)}
// phone normalisation
const np=async s=>(await q(`select public.normalize_phone(${s===null?"null":`'${s}'`}) n`)).rows[0].n;
for(const s of["9876543210","98765 43210","+91 9876543210","09876543210","919876543210","+91-98765-43210"]) ok(`normalize '${s}' -> 9876543210`,await np(s)==="9876543210");
for(const s of["1234567890","98765","","+91 98765 4321","5876543210","98765432101234",null]) ok(`invalid '${s}' -> NULL`,await np(s)===null);
const reg=async(u,name,phone,o={})=>{await as(u);const r=await q(`select public.register_visit('${name}','${phone}',${o.owner?`'${o.owner}'`:"null"},'${o.city??"Kota"}',null,${o.members??"null"},'${o.consent??"SOCIAL_OK"}',${o.conf??true},${o.ov??false},${o.reason?`'${o.reason}'`:"null"}) r`);return r.ok?r.rows[0].r:{err:r.err}};
const cnt=async t=>{await as(null);return (await q(`select count(*)::int c from ${t}`)).rows[0].c};
let r=await reg(U.guide,"Sharma Family","+91 98765 43210",{owner:"father",members:4});
ok("guide registers (+91 spaced number): ok + code XXXX-XXXX-XXXX",r.ok&&/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/.test(r.memory_code));
await as(null); let ph=(await q("select phone, owner_label, is_primary from visit_phones")).rows; ok("phone stored normalised (10 digits), primary, owner saved",ph.length===1&&ph[0].phone==="9876543210"&&ph[0].is_primary&&ph[0].owner_label==="father");
r=await reg(U.guide,"Sharma Again","09876543210"); ok("same number (0-prefix) within 7 days BLOCKED",r.ok===false&&r.code==="DUPLICATE_PHONE"&&!!r.message_hi&&!!r.message_en&&!!r.blocked_until);
r=await reg(U.guide2,"Other Guide","919876543210"); ok("blocked for a different guide too (global rule)",r.code==="DUPLICATE_PHONE");
ok("blocked attempts saved NOTHING (1 visit, 1 phone)",(await cnt("visits"))===1&&(await cnt("visit_phones"))===1);
r=await reg(U.guide,"Sharma Again","9876543210",{ov:true,reason:"family returned"}); ok("guide cannot override",r.code==="OVERRIDE_NOT_ALLOWED");
r=await reg(U.cam,"Sharma Again","9876543210",{ov:true,reason:"family returned"}); ok("cameraman cannot override",r.code==="OVERRIDE_NOT_ALLOWED");
r=await reg(U.admin,"Sharma Again","9876543210",{ov:true}); ok("admin override needs a reason",r.code==="OVERRIDE_REASON_REQUIRED");
r=await reg(U.admin,"Sharma Again","9876543210",{ov:true,reason:"family returned"}); ok("admin override works",r.ok===true&&r.override===true);
await as(null); r=(await q("select duplicate_override_reason from visits where id='"+r.visit_id+"'")).rows[0]; ok("override reason stored",r.duplicate_override_reason==="family returned");
// 7-day window edges
await db.exec("alter table visits disable trigger trg_visits_guard_update; update visits set visited_at = now() - interval '6 days 23 hours'; alter table visits enable trigger trg_visits_guard_update;");
r=await reg(U.guide,"Edge A","9876543210"); ok("6 days 23 hours ago: still blocked",r.code==="DUPLICATE_PHONE");
await as(null); await db.exec("alter table visits disable trigger trg_visits_guard_update; update visits set visited_at = now() - interval '7 days 1 hour'; alter table visits enable trigger trg_visits_guard_update;");
r=await reg(U.guide,"Edge B","9876543210"); ok("7 days 1 hour ago: allowed again",r.ok===true);
// validation: nothing saved
const before=await cnt("visits");
r=await reg(U.guide,"X","9876543211"); ok("1-letter name rejected (bilingual)",r.code==="INVALID_NAME"&&!!r.message_hi);
r=await reg(U.guide,"Valid Name","12345"); ok("bad phone rejected",r.code==="INVALID_PHONE"&&!!r.message_hi);
r=await reg(U.guide,"Valid Name","9876500001",{city:" "}); ok("blank city rejected",r.code==="INVALID_CITY");
r=await reg(U.guide,"Valid Name","9876500001",{members:0}); ok("members 0 rejected",r.code==="INVALID_MEMBERS");
r=await reg(U.guide,"Valid Name","9876500001",{members:501}); ok("members 501 rejected",r.code==="INVALID_MEMBERS");
r=await reg(U.guide,"Valid Name","9876500001",{consent:"NOT_TAKEN"}); ok("status 4 cannot be chosen at registration",r.code==="INVALID_CONSENT");
r=await reg(U.guide,"Valid Name","9876500001",{conf:false}); ok("visitor confirmation required",r.code==="CONFIRM_REQUIRED");
ok("all rejected attempts saved nothing",(await cnt("visits"))===before);
r=await reg(U.none,"Valid Name","9876500001"); ok("no-profile user cannot register",r.code==="NOT_STAFF");
r=await reg(U.guide,"Refuser","9876500002",{consent:"REFUSED"}); ok("refused visitor registers with NO code",r.ok===true&&r.memory_code===null);
await as(null); await db.exec("set role anon"); r=await q("select public.register_visit('Anon Person','9876500003',null,'Kota',null,null,'SOCIAL_OK',true,false,null)"); ok("anonymous cannot call register_visit",!r.ok);
// lookup
await as(U.guide); r=(await q("select public.lookup_returning_visitor('98765 43210') r")).rows[0].r;
ok("lookup: returning with name, city, last visit, status",r.ok&&r.returning&&r.name==="Edge B"&&r.city==="Kota"&&!!r.last_visit_at);
ok("lookup exposes only the 5 permitted fields",Object.keys(r).sort().join()==="blocked_until,city,last_visit_at,member_count,name,ok,returning".split(",").sort().join()&&!("phone" in r)&&!("consent" in r));
ok("lookup: recent visit shows a blocked_until date",!!r.blocked_until);
r=(await q("select public.lookup_returning_visitor('9123456789') r")).rows[0].r; ok("lookup: unknown number -> not returning",r.ok&&r.returning===false);
r=(await q("select public.lookup_returning_visitor('123') r")).rows[0].r; ok("lookup: invalid number rejected",r.code==="INVALID_PHONE");
await as(U.none); r=(await q("select public.lookup_returning_visitor('9876543210') r")).rows[0].r; ok("lookup: non-staff refused",r.code==="NOT_STAFF");
await as(null); await db.exec("set role anon"); r=await q("select public.lookup_returning_visitor('9876543210')"); ok("lookup: anonymous cannot call",!r.ok);
// dashboard
await as(U.admin); let d=(await q("select public.dashboard_stats() r")).rows[0].r;
const tv=(await (async()=>{await as(null);return (await q("select count(*)::int c from visits")).rows[0].c})());
ok("dashboard (admin): total = real row count",d.ok&&d.total===tv);
ok("dashboard: 7 daily buckets, sum <= total",d.daily.length===7&&d.daily.reduce((a,x)=>a+x.count,0)<=d.total);
ok("dashboard: returning visits counted exactly (1: only the latest visit has an EARLIER visit with the same number)",d.returning===1);
ok("dashboard: recent list <=5, no phone numbers",d.recent.length<=5&&!JSON.stringify(d).match(/98765\d{5}/));
await as(U.guide2); d=(await q("select public.dashboard_stats() r")).rows[0].r; ok("dashboard (guide2 with no visits): own scope = 0",d.total===0);
await as(U.guide); d=(await q("select public.dashboard_stats() r")).rows[0].r; ok("dashboard (guide): own visits only",d.total>0&&d.total<tv);
await as(null); await db.exec("set role anon"); r=await q("select public.dashboard_stats()"); ok("dashboard: anonymous cannot call",!r.ok);
// storage
await as(null); r=(await q("select public, file_size_limit, allowed_mime_types from storage.buckets where id='record-photos'")).rows[0];
ok("bucket private, 5 MB, 3 image types",r.public===false&&Number(r.file_size_limit)===5242880&&r.allowed_mime_types.length===3);
await as(U.guide); r=await q(`insert into storage.objects(bucket_id,name,owner) values('record-photos','abc-123.jpg','${U.guide}')`); ok("ASCII path accepted",r.ok);
r=await q(`insert into storage.objects(bucket_id,name,owner) values('record-photos','फोटो.jpg','${U.guide}')`); ok("non-ASCII path rejected",!r.ok);
r=await q(`insert into storage.objects(bucket_id,name,owner) values('record-photos','../evil.jpg','${U.guide}')`); ok("path traversal rejected",!r.ok);
// create-on-schema hardening + definer functions not callable by staff
r=await q("create table public.hack(x int)"); ok("staff cannot create objects in public schema",!r.ok);
r=await q("select public.generate_memory_code()"); ok("staff cannot call internal generate_memory_code()",!r.ok);
// optional lockdown
await as(null); await db.exec(fs.readFileSync(R+"migrations/003_lockdown_direct_inserts.sql","utf8")); await db.exec(fs.readFileSync(R+"migrations/003_lockdown_direct_inserts.sql","utf8"));
await as(U.guide); r=await q(`insert into visits(visitor_name,city,registered_by,consent_status,consent_confirmed_at) values('Direct','Kota','${U.guide}','SOCIAL_OK',now())`); ok("003: direct insert into visits now blocked",!r.ok);
r=await reg(U.guide,"After Lockdown","9876500009"); ok("003: register_visit still works",r.ok===true);
console.log(`\n${P} passed, ${F} failed`);
