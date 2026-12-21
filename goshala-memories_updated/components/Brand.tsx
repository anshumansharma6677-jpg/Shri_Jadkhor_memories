import { T } from "@/config/terms";

// Official assets live in /public/brand. Never stretch or crop the logo; photos keep their proportions.
export function HeroBanner({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <section className="relative mb-5 h-32 overflow-hidden rounded-xl border border-gold/50 sm:h-40">
      <img src="/brand/gomata.webp" alt={T.brand.gomataAlt} width={900} height={1431}
        className="absolute inset-0 h-full w-full object-cover object-[50%_28%]" />
      <div className="absolute inset-0 bg-gradient-to-r from-moss/90 via-moss/60 to-transparent" />
      <div className="relative flex h-full flex-col justify-center px-5 text-white">
        <p className="text-xl font-extrabold sm:text-2xl">{title}</p>
        {subtitle && <p className="text-sm opacity-90">{subtitle}</p>}
      </div>
    </section>
  );
}

export function GurudevCard() {
  return (
    <figure className="flex items-center gap-4 rounded-xl border border-gold/60 bg-white p-3">
      <img src="/brand/gurudev.webp" alt={T.brand.gurudevAlt} width={900} height={598} className="h-28 w-auto shrink-0" />
      <figcaption className="font-semibold text-moss">{T.brand.blessing}</figcaption>
    </figure>
  );
}

export function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <img src="/brand/gomata.webp" alt={T.brand.gomataAlt} width={900} height={1431}
        className="size-24 rounded-full border border-gold/60 object-cover object-[50%_28%]" />
      <p>{text}</p>
    </div>
  );
}
