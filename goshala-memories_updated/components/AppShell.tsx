import { T } from "@/config/terms";
import { signOut } from "@/app/login/actions";
import NavLinks from "./NavLinks";

export default function AppShell({ name, role, children }: { name: string; role: string; children: React.ReactNode }) {
  const roleLabel = T.roles[role as keyof typeof T.roles] ?? role;
  const brand = (
    <div className="flex items-center gap-3">
      <img src="/brand/logo.png" alt={T.brand.logoAlt} width={512} height={512} className="size-12 shrink-0 object-contain" />
      <div className="leading-tight">
        <p className="font-extrabold text-moss">{T.appName}</p>
        <p className="text-xs">{T.brand.institution}</p>
      </div>
    </div>
  );
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[16rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-gold/40 bg-white p-4 md:flex">
        {brand}
        <nav aria-label={T.nav.menu}><NavLinks variant="side" /></nav>
        <div className="mt-auto border-t border-line pt-4">
          <p className="font-semibold">{name}</p>
          <p className="mb-2 text-sm">{roleLabel}</p>
          <form action={signOut}><button className="underline">{T.nav.signOut}</button></form>
        </div>
      </aside>
      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-gold/40 bg-white px-4 py-2 md:hidden">
          {brand}
          <form action={signOut}><button className="min-h-11 px-2 underline">{T.nav.signOut}</button></form>
        </header>
        <main className="fade-up mx-auto w-full max-w-4xl flex-1 p-4 pb-28 md:p-8">{children}</main>
        <nav aria-label={T.nav.menu} className="fixed inset-x-0 bottom-0 z-10 border-t border-gold/40 bg-white p-1 md:hidden"><NavLinks variant="bottom" /></nav>
      </div>
    </div>
  );
}
