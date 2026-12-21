"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const ID_DOMAIN = "goshala.example.com"; // internal only, no mail is ever sent

// A full email is used as typed; a short staff ID gets the internal domain added.
function toEmail(input: string) {
  const v = input.trim().toLowerCase();
  return v.includes("@") ? v : `${v}@${ID_DOMAIN}`;
}

export type LoginState = { error?: string };

export async function signIn(_: LoginState, f: FormData): Promise<LoginState> {
  const sb = await createClient();
  const { error } = await sb.auth.signInWithPassword({
    email: toEmail(String(f.get("staff_id") ?? "")),
    password: String(f.get("password") ?? ""),
  });
  if (error) return { error: "Staff ID or password is incorrect." };
  redirect("/dashboard");
}

export async function signOut() {
  const sb = await createClient();
  await sb.auth.signOut();
  redirect("/login");
}
