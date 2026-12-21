"use client";
import { useActionState, useRef, useState, useTransition } from "react";
import { T } from "@/config/terms";
import VoiceInput from "@/components/VoiceInput";
import { shrink } from "@/lib/shrink";
import { normalizePhone } from "@/lib/phone";
import { registerVisit, lookupVisitor, notifyCameraman, type RegState, type Lookup } from "./actions";

const OPTIONS = ["SOCIAL_OK", "PERSONAL_ONLY", "REFUSED"] as const;
const outline = "min-h-11 rounded-lg border border-moss px-3 font-semibold text-moss";
const label = "flex flex-col gap-1 font-semibold";
const fmt = (d?: string | null) => d ? new Date(d).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }) : "";

function Notify({ visitId }: { visitId: string }) {
  const [msg, setMsg] = useState("");
  const [busy, start] = useTransition();
  const done = msg === T.register.notified;
  return (
    <div className="mt-4">
      <button type="button" className="btn" disabled={busy || done}
        onClick={() => start(async () => { const r = await notifyCameraman(visitId); setMsg(r.error ?? T.register.notified); })}>
        {done ? `✓ ${msg}` : T.register.notify}
      </button>
      {msg && !done && <p role="alert" className="mt-2 text-red-700">{msg}</p>}
    </div>
  );
}

export default function RegisterForm({ isAdmin }: { isAdmin: boolean }) {
  const [s, action, pending] = useActionState<RegState, FormData>(registerVisit, {});
  const cam = useRef<HTMLInputElement>(null);
  const gal = useRef<HTMLInputElement>(null);
  const [attached, setAttached] = useState(false);
  const [consent, setConsent] = useState("");
  const [lang, setLang] = useState<string>(T.voice.languages[0].code);
  const [phoneBad, setPhoneBad] = useState(false);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [override, setOverride] = useState(false);

  async function checkPhone(v: string) {
    setLookup(null);
    if (!v.trim()) { setPhoneBad(false); return; }
    if (!normalizePhone(v)) { setPhoneBad(true); return; }
    setPhoneBad(false);
    const r = await lookupVisitor(v);
    if (r.ok) setLookup(r);
  }
  async function pick(e: React.ChangeEvent<HTMLInputElement>, other: React.RefObject<HTMLInputElement | null>) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const dt = new DataTransfer(); dt.items.add(await shrink(f));
      e.target.files = dt.files;
      if (other.current) other.current.value = "";
      setAttached(true);
    } catch { setAttached(false); }
  }
  function clearPhoto() {
    if (cam.current) cam.current.value = "";
    if (gal.current) gal.current.value = "";
    setAttached(false);
  }
  const blocked = !!lookup?.blocked_until;

  if (s.visitId) {
    return (
      <section className="fade-up rounded-xl border-2 border-marigold bg-white p-6 text-center">
        <p>{T.register.codeFor} <strong>{s.name}</strong></p>
        {s.code ? (
          <>
            <p className="my-4 select-all text-4xl font-extrabold tracking-wider text-moss" aria-live="polite">{s.code}</p>
            <p className="mb-2">{T.register.giveCode}</p>
            <Notify visitId={s.visitId} />
          </>
        ) : <p className="my-4 font-semibold">{T.register.noCode}</p>}
        {s.warning && <p role="alert" className="mt-3 text-red-700">{s.warning}</p>}
        <a href="/register" className="btn mt-4 inline-flex items-center justify-center">{T.register.next}</a>
      </section>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={label}>{T.voice.language}
        <select className="field" value={lang} onChange={(e) => setLang(e.target.value)}>
          {T.voice.languages.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
        <span className="text-sm font-normal">{T.voice.hint}</span>
      </label>
      <label className={label}>{T.fields.phone}
        <VoiceInput speechLang={lang} digitsOnly name="contact_number" type="tel" inputMode="tel" autoComplete="off" required
          aria-invalid={phoneBad} onBlur={(e) => checkPhone(e.currentTarget.value)} onValue={checkPhone} />
        {phoneBad && <span role="alert" className="text-sm font-normal text-red-700">{T.lookup.badPhoneEn} · {T.lookup.badPhoneHi}</span>}
      </label>

      {lookup?.returning && (
        <div role="status" className="fade-up rounded-lg border border-gold bg-white p-3">
          <p className="font-extrabold text-moss">{T.lookup.returning}</p>
          <p>{lookup.name} · {lookup.city}{lookup.member_count ? ` · ${lookup.member_count}` : ""}</p>
          <p className="text-sm">{T.lookup.lastVisit}: {fmt(lookup.last_visit_at)}</p>
          {blocked && (
            <p className="mt-2 font-semibold text-red-700">{T.lookup.blockedEn} {T.lookup.blockedHi}<br />
              <span className="font-normal">{T.lookup.until}: {fmt(lookup.blocked_until)}</span></p>
          )}
          {blocked && isAdmin && (
            <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
              <label className="flex items-start gap-3"><input type="checkbox" name="override" className="mt-1 size-6 accent-moss"
                checked={override} onChange={(e) => setOverride(e.target.checked)} /><span>{T.lookup.override}</span></label>
              {override && <label className={label}>{T.lookup.reason}<input className="field" name="override_reason" minLength={5} required /></label>}
            </div>
          )}
        </div>
      )}

      <label className={label}>{T.fields.name}<VoiceInput speechLang={lang} name="visitor_name" required maxLength={120} /></label>
      <label className={label}>{T.fields.phoneOwner}<VoiceInput speechLang={lang} name="phone_owner" /></label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className={label}>{T.fields.city}<VoiceInput speechLang={lang} name="city" required /></label>
        <label className={label}>{T.fields.state}<VoiceInput speechLang={lang} name="state" /></label>
      </div>
      <label className={label}>{T.fields.members}<input className="field" name="member_count" type="number" inputMode="numeric" min={1} max={500} /></label>

      <fieldset className="flex flex-col gap-2 rounded-lg border border-line bg-white p-3">
        <legend className="px-1 font-semibold">{T.fields.consentTitle}</legend>
        {OPTIONS.map((o) => (
          <label key={o} className="flex items-start gap-3 py-1">
            <input type="radio" name="consent_status" value={o} required className="mt-1 size-6 accent-moss"
              onChange={() => { setConsent(o); if (o === "REFUSED") clearPhoto(); }} />
            <span>{T.consent[o]}</span>
          </label>
        ))}
        <label className="mt-1 flex items-start gap-3 border-t border-line pt-3">
          <input name="confirmed" type="checkbox" required className="mt-1 size-6 accent-moss" />
          <span>{T.fields.confirm}</span>
        </label>
      </fieldset>

      {consent && consent !== "REFUSED" && (
        <div className="flex flex-col gap-2 rounded-lg border border-line bg-white p-3">
          <p className="font-semibold">{T.fields.photo}</p>
          <p className="text-sm">{T.fields.photoHint}</p>
          <input ref={cam} name="record_photo" type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => pick(e, gal)} />
          <input ref={gal} name="record_photo" type="file" accept="image/*" className="hidden" onChange={(e) => pick(e, cam)} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => cam.current?.click()} className={outline}>{T.visits.takePhoto}</button>
            <button type="button" onClick={() => gal.current?.click()} className={outline}>{T.visits.choosePhoto}</button>
          </div>
          {attached && <p className="text-sm font-semibold text-moss">✓ {T.fields.photoAttached}{" "}<button type="button" onClick={clearPhoto} className="underline">{T.fields.photoRemove}</button></p>}
        </div>
      )}
      {s.error && (
        <p role="alert" className="text-red-700">
          {s.errorHi && <>{s.errorHi}<br /></>}{s.error}
          {s.blockedUntil && <><br />{T.lookup.until}: {fmt(s.blockedUntil)}</>}
        </p>
      )}
      <button className="btn" disabled={pending || (blocked && !isAdmin)}>{pending ? T.register.saving : T.register.button}</button>
    </form>
  );
}
