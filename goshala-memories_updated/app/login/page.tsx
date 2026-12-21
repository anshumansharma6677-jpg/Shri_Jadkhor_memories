"use client";
import { useActionState } from "react";
import { T } from "@/config/terms";
import { GurudevCard } from "@/components/Brand";
import { signIn, type LoginState } from "./actions";

export default function Login() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <main className="min-h-dvh md:grid md:grid-cols-2">
      <section className="relative h-60 overflow-hidden md:h-auto">
        <img src="/brand/gomata.webp" alt={T.brand.gomataAlt} width={1200} height={1909}
          className="absolute inset-0 size-full object-cover object-[50%_28%]" />
        <div className="absolute inset-0 bg-gradient-to-t from-moss/90 via-moss/30 to-transparent" />
        <div className="relative flex h-full flex-col justify-end gap-3 p-6 text-white">
          <img src="/brand/logo.png" alt={T.brand.logoAlt} width={512} height={512} className="size-16 rounded-xl bg-white object-contain p-1 md:size-24" />
          <div>
            <p className="text-2xl font-extrabold md:text-3xl">{T.brand.institution}</p>
            <p className="opacity-90">{T.appName}</p>
          </div>
        </div>
      </section>
      <section className="fade-up mx-auto flex w-full max-w-md flex-col justify-center gap-6 p-6 md:p-10">
        <GurudevCard />
        <div>
          <h1 className="text-2xl font-extrabold text-moss">{T.login.subtitle}</h1>
        </div>
        <form action={action} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1 font-semibold">{T.login.email}
            <input className="field" name="staff_id" type="text" autoCapitalize="none" autoCorrect="off" autoComplete="username" required />
          </label>
          <label className="flex flex-col gap-1 font-semibold">{T.login.password}
            <input className="field" name="password" type="password" autoComplete="current-password" required />
          </label>
          {state.error && <p role="alert" className="text-red-700">{state.error}</p>}
          <button className="btn" disabled={pending}>{pending ? "Signing in…" : T.login.button}</button>
        </form>
      </section>
    </main>
  );
}
