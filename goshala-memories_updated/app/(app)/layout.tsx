import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AppShell from "@/components/AppShell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data: p } = await sb.from("staff_profiles").select("full_name, role, is_active").eq("id", user.id).single();
  return <AppShell name={p?.full_name ?? "—"} role={p?.is_active ? p.role : ""}>{children}</AppShell>;
}
