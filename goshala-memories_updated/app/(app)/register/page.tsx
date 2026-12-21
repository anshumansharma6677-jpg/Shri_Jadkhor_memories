import { createClient } from "@/lib/supabase/server";
import { T } from "@/config/terms";
import RegisterForm from "./form";

export default async function RegisterPage() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  const { data: p } = await sb.from("staff_profiles").select("role, is_active").eq("id", user!.id).single();
  return (
    <>
      <h1 className="mb-4 text-xl font-extrabold text-moss">{T.register.title}</h1>
      {p?.is_active ? <RegisterForm isAdmin={p.role === "admin"} /> : (
        <p role="alert">No staff profile found for this account. Ask an administrator to add you as admin, guide or cameraman.</p>
      )}
    </>
  );
}
