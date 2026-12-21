"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { T } from "@/config/terms";

const ICONS: Record<string, string> = {
  "/dashboard": "M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z",
  "/register": "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
  "/visits": "M3 5h18v2H3V5zm0 6h18v2H3v-2zm0 6h18v2H3v-2z",
};
const ITEMS = [
  { href: "/dashboard", label: T.nav.dashboard },
  { href: "/register", label: T.nav.register },
  { href: "/visits", label: T.nav.visits },
];

export default function NavLinks({ variant }: { variant: "side" | "bottom" }) {
  const path = usePathname();
  return (
    <ul className={variant === "side" ? "flex flex-col gap-1" : "grid grid-cols-3"}>
      {ITEMS.map((i) => {
        const active = path === i.href || path.startsWith(i.href + "/");
        return (
          <li key={i.href}>
            <Link href={i.href} aria-current={active ? "page" : undefined}
              className={`flex min-h-12 items-center gap-3 rounded-lg px-3 font-semibold transition-colors ${
                variant === "bottom" ? "flex-col justify-center gap-0.5 text-xs" : ""} ${
                active ? "bg-moss text-white" : "text-ink hover:bg-paper"}`}>
              <svg viewBox="0 0 24 24" className="size-5 shrink-0 fill-current" aria-hidden="true"><path d={ICONS[i.href]} /></svg>
              {i.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
