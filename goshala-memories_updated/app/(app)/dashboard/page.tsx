import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { T } from "@/config/terms";
import { HeroBanner } from "@/components/Brand";
import CountUp from "@/components/CountUp";

type Stats = {
  ok: boolean; role: string; total: number; today: number; returning: number; pending_uploads: number; photos_7d: number;
  by_consent: Record<string, number>; daily: { day: string; count: number }[];
  recent: { id: string; name: string; city: string; code: string | null; at: string; consent: string }[];
};

function Stat({ label, value, i }: { label: string; value: number; i: number }) {
  return (
    <div className="fade-up lift rounded-xl border border-gold/50 bg-white p-4" style={{ animationDelay: `${i * 70}ms` }}>
      <p className="text-sm">{label}</p>
      <p className="text-3xl font-extrabold text-moss"><CountUp value={value} /></p>
    </div>
  );
}

export default async function Dashboard() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  const { data: p } = await sb.from("staff_profiles").select("full_name, role").eq("id", user!.id).single();
  const { data } = await sb.rpc("dashboard_stats");
  const s = data as Stats | null;
  const title = `${T.brand.welcome}${p ? `, ${p.full_name}` : ""}`;

  if (!s?.ok) {
    return (<><HeroBanner title={title} subtitle={T.brand.institution} /><p role="alert">{T.dashboard.unavailable}</p></>);
  }
  const max = Math.max(1, ...s.daily.map((d) => d.count));
  const link = "btn inline-flex items-center justify-center";
  return (
    <div className="flex flex-col gap-6">
      <HeroBanner title={title} subtitle={T.roles[s.role as keyof typeof T.roles]} />
      {s.role === "guide" && <p className="text-sm">{T.dashboard.ownOnly}</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat i={0} label={T.dashboard.total} value={s.total} />
        <Stat i={1} label={T.dashboard.today} value={s.today} />
        <Stat i={2} label={T.dashboard.returning} value={s.returning} />
        <Stat i={3} label={T.dashboard.pending} value={s.pending_uploads} />
      </div>

      <section className="rounded-xl border border-gold/50 bg-white p-4" aria-labelledby="chart-h">
        <h2 id="chart-h" className="mb-3 font-extrabold text-moss">{T.dashboard.last7}</h2>
        <div className="flex h-36 items-end gap-2" role="img" aria-label={s.daily.map((d) => `${d.day}: ${d.count}`).join(", ")}>
          {s.daily.map((d, i) => (
            <div key={d.day} className="flex h-full flex-1 flex-col justify-end text-center text-xs">
              <span className="mb-1 font-semibold">{d.count}</span>
              <div className="bar w-full rounded-t bg-moss" style={{ height: `${Math.max(4, (d.count / max) * 100)}%`, animationDelay: `${i * 60}ms` }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-2 text-center text-xs">
          {s.daily.map((d) => <span key={d.day} className="flex-1">{new Date(d.day).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" })}</span>)}
        </div>
      </section>

      <section aria-labelledby="recent-h">
        <h2 id="recent-h" className="mb-2 font-extrabold text-moss">{T.dashboard.recent}</h2>
        {s.recent.length === 0 ? <p>{T.dashboard.none}</p> : (
          <ul className="flex flex-col gap-2">
            {s.recent.map((r, i) => (
              <li key={r.id} className="fade-up flex items-center justify-between gap-3 rounded-lg border border-line bg-white p-3" style={{ animationDelay: `${i * 60}ms` }}>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{r.name} <span className="font-normal">· {r.city}</span></p>
                  <p className="text-sm">{new Date(r.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</p>
                </div>
                <div className="text-right text-sm"><p className="font-extrabold text-moss">{r.code ?? T.visits.noCode}</p>
                  <p>{T.consentShort[r.consent as keyof typeof T.consentShort]}</p></div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3" aria-label={T.dashboard.quick}>
        <Link href="/register" className={link}>{T.register.title}</Link>
        <Link href="/visits" className={`${link} !bg-white !text-moss border border-moss`}>{T.visits.title}</Link>
      </section>
      <p className="text-sm">{T.dashboard.photos}: <strong>{s.photos_7d}</strong></p>
    </div>
  );
}
