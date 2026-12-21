import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { T } from "@/config/terms";
import { EmptyState } from "@/components/Brand";

const PAGE = 20;
const CONSENTS = ["SOCIAL_OK", "PERSONAL_ONLY", "REFUSED", "NOT_TAKEN"];
type Sp = { q?: string; consent?: string; page?: string; sort?: string };

export default async function Visits({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  const { data: p } = await sb.from("staff_profiles").select("role").eq("id", user!.id).single();

  // Cameraman sees the upload queue (visits that want photos); guides see own recent visits; admin sees all.
  const queue = p?.role === "cameraman";
  const clean = (sp.q ?? "").replace(/[^\p{L}\p{N}\s-]/gu, "").trim();
  const consent = CONSENTS.includes(sp.consent ?? "") ? sp.consent! : "";
  const asc = sp.sort === "old";
  const page = Math.max(1, Number(sp.page) || 1);
  let query: any = queue
    ? sb.from("v_pending_uploads").select("visit_id, memory_code, visitor_name, city, state, consent_status, visited_at", { count: "exact" })
    : sb.from("visits").select("id, memory_code, visitor_name, city, state, consent_status, visited_at, cameraman_notified_at", { count: "exact" });
  query = query.order("visited_at", { ascending: asc }).range((page - 1) * PAGE, page * PAGE - 1);
  if (clean) query = query.or(`memory_code.ilike.%${clean}%,visitor_name.ilike.%${clean}%`);
  if (consent) query = query.eq("consent_status", consent);
  const { data, count } = await query;
  const rows: any[] = (data ?? []).map((r: any) => ({ ...r, id: r.id ?? r.visit_id }));
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));

  const urls: Record<string, string> = {};
  if (rows.length) {
    const { data: ph } = await sb.from("record_photos").select("visit_id, storage_path").in("visit_id", rows.map((r) => r.id));
    const paths = (ph ?? []).map((x: any) => x.storage_path as string);
    if (paths.length) {
      const { data: signed } = await sb.storage.from("record-photos").createSignedUrls(paths, 600);
      const byPath: Record<string, string> = {};
      signed?.forEach((d) => { if (d.path && d.signedUrl) byPath[d.path] = d.signedUrl; });
      (ph ?? []).forEach((x: any) => { if (byPath[x.storage_path]) urls[x.visit_id] = byPath[x.storage_path]; });
    }
  }
  const href = (n: number) => `/visits?${new URLSearchParams({ ...(clean && { q: clean }), ...(consent && { consent }), ...(asc && { sort: "old" }), page: String(n) })}`;

  return (
    <>
      <h1 className="mb-4 text-xl font-extrabold text-moss">{T.visits.title}</h1>
      <form className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-[1fr_auto_auto_auto]" method="get">
        <input className="field col-span-2 md:col-span-1" name="q" defaultValue={clean} placeholder={T.visits.search} aria-label={T.visits.search} />
        {!queue && (
          <select className="field" name="consent" defaultValue={consent} aria-label={T.dashboard.consent}>
            <option value="">{T.dashboard.consent}</option>
            {CONSENTS.map((c) => <option key={c} value={c}>{T.consentShort[c as keyof typeof T.consentShort]}</option>)}
          </select>
        )}
        <select className="field" name="sort" defaultValue={asc ? "old" : "new"} aria-label="Sort">
          <option value="new">Newest first</option><option value="old">Oldest first</option>
        </select>
        <button className="btn !w-auto">Go</button>
      </form>
      {rows.length === 0 && <EmptyState text={T.visits.none} />}
      <ul className="flex flex-col gap-3">
        {rows.map((r, i) => (
          <li key={r.id} className="fade-up flex gap-3 rounded-lg border border-line bg-white p-3" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
            {urls[r.id]
              ? <img src={urls[r.id]} alt={`Record photo of ${r.visitor_name}`} className="size-24 shrink-0 rounded-lg object-cover" />
              : <div className="grid size-24 shrink-0 place-items-center rounded-lg bg-paper text-sm">{T.visits.noPhoto}</div>}
            <div className="min-w-0">
              <p className="text-lg font-extrabold tracking-wide text-moss">{r.memory_code ?? T.visits.noCode}</p>
              <p className="font-semibold">{r.visitor_name}</p>
              <p className="text-sm">{r.city}{r.state ? `, ${r.state}` : ""}</p>
              <p className="text-sm">{new Date(r.visited_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</p>
              <p className="text-sm font-semibold">{T.consentShort[r.consent_status as keyof typeof T.consentShort]}{r.cameraman_notified_at ? ` · ${T.visits.notified}` : ""}</p>
            </div>
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-between" aria-label="Pages">
          {page > 1 ? <Link className="underline" href={href(page - 1)}>← Previous</Link> : <span />}
          <span className="text-sm">Page {page} / {pages}</span>
          {page < pages ? <Link className="underline" href={href(page + 1)}>Next →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
