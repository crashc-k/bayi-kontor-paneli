import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { PrefsProvider } from "@/components/providers/Prefs";
import { SummaryProvider } from "@/components/providers/Summary";
import { AppShell } from "@/components/shell/AppShell";
import "./globals.css";

// latin-ext: Türkçe karakterler (ğ, ş, İ, ı) aynı yazı tipinde çizilsin.
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "Bayi Kontör Paneli",
  description: "Bayi bakiyeli kontör yükleme paneli (prototip)",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f5f3" },
    { media: "(prefers-color-scheme: dark)", color: "#12110f" },
  ],
};

// İlk boyamadan önce tema sınıfı: kayıtlı tercih yoksa sistem tercihi (yanıp sönme olmasın).
const themeScript = `try{var t=localStorage.getItem("theme");var d=t==="dark"||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);var l=localStorage.getItem("lang");if(l==="en")document.documentElement.lang="en"}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        <PrefsProvider>
          <SummaryProvider>
            <AppShell>{children}</AppShell>
          </SummaryProvider>
        </PrefsProvider>
      </body>
    </html>
  );
}
