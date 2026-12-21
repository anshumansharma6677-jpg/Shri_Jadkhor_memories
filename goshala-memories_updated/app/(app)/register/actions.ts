"use server";
import { createClient } from "@/lib/supabase/server";

export type RegState = {
  error?: string; errorHi?: string; blockedUntil?: string; warning?: string;
  visitId?: string; code?: string | null; name?: string; consent?: string;
};
export type Lookup = { ok: boolean; returning?: boolean; name?: string; city?: string; member_count?: number | null; last_visit_at?: string; blocked_until?: string | null };
const MAX_PHOTO = 5 * 1024 * 1024; // matches the private bucket limit

export async function lookupVisitor(phone: string): Promise<Lookup> {
  const sb = await createClient();
  const { data, error } = await sb.rpc("lookup_returning_visitor", { p_phone: phone });
  if (error || !data) return { ok: false };
  return data as Lookup;
}

export async function registerVisit(_: RegState, f: FormData): Promise<RegState> {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { error: "Your session has expired. Please sign in again.", errorHi: "आपका सत्र समाप्त हो गया है। कृपया फिर से साइन इन करें।" };

  const consent = String(f.get("consent_status") ?? "");
  const photo = f.getAll("record_photo").find((x) => x instanceof File && x.size > 0) as File | undefined;
  if (photo && (!["image/jpeg", "image/png", "image/webp"].includes(photo.type) || photo.size > MAX_PHOTO)) {
    return { error: "The photo must be a JPG, PNG or WebP image under 5 MB.", errorHi: "फोटो JPG, PNG या WebP होनी चाहिए और 5 MB से छोटी।" };
  }
  const mc = String(f.get("member_count") ?? "").trim();

  // One atomic database call: the visit and its phone number are saved together, or not at all.
  const { data, error } = await sb.rpc("register_visit", {
    p_name: String(f.get("visitor_name") ?? ""), p_phone: String(f.get("contact_number") ?? ""),
    p_owner: String(f.get("phone_owner") ?? ""), p_city: String(f.get("city") ?? ""), p_state: String(f.get("state") ?? ""),
    p_members: mc ? Number(mc) : null, p_consent: consent || null, p_confirmed: f.get("confirmed") === "on",
    p_override: f.get("override") === "on", p_override_reason: String(f.get("override_reason") ?? ""),
  });
  if (error || !data) return { error: "Could not save the registration. Please try again.", errorHi: "पंजीकरण सहेजा नहीं जा सका। कृपया फिर से प्रयास करें।" };
  if (!data.ok) return { error: data.message_en, errorHi: data.message_hi, blockedUntil: data.blocked_until };

  let warning: string | undefined;
  if (photo && consent !== "REFUSED") {
    const path = `${data.visit_id}-${Date.now()}.jpg`; // ASCII only, as the storage rule requires
    const up = await sb.storage.from("record-photos").upload(path, photo, { contentType: photo.type });
    const rp = up.error ? null : await sb.from("record_photos").insert({ visit_id: data.visit_id, storage_path: path, size_bytes: photo.size });
    if (up.error || rp?.error) warning = "The visit was saved, but the photo could not be saved. / पंजीकरण हो गया, पर फोटो सहेजी नहीं जा सकी।";
  }
  return { visitId: data.visit_id, code: data.memory_code, name: String(f.get("visitor_name") ?? "").trim(), consent, warning };
}

export async function notifyCameraman(visitId: string): Promise<{ error?: string }> {
  const sb = await createClient();
  const { error } = await sb.rpc("notify_cameraman", { p_visit: visitId });
  return error ? { error: "Could not notify the cameraman. It may already be done." } : {};
}
