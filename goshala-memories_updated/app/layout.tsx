import "./globals.css";
import { Mukta } from "next/font/google";
import type { Metadata, Viewport } from "next";

const mukta = Mukta({ subsets: ["latin", "devanagari"], weight: ["400", "600", "800"], variable: "--font-mukta" });
export const metadata: Metadata = { title: "Goshala Memories · Shri Jadkhor Godham", description: "Visitor registration and photo memories at Shri Jadkhor Godham" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1f4d36" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={mukta.variable}>
      <body className="font-sans min-h-dvh antialiased">{children}</body>
    </html>
  );
}
