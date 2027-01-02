import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NativeNotice } from "@/components/native/NativeNotice";
import { AuthProvider } from "@/components/providers/Auth";
import { PrefsProvider } from "@/components/providers/Prefs";
import { PwaRegister } from "@/components/providers/PwaRegister";
import "./globals.css";

// latin-ext: Türkçe karakterler (ğ, ş, İ, ı) aynı yazı tipinde çizilsin.
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "Bayi Kontör Paneli",
  description: "Bayi bakiyeli yurtiçi, uluslararası ve dijital/e-pin yükleme paneli",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Bayi Kontör",
  },
  icons: {
    icon: "/icons/icon.svg",
    apple: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f5f3" },
    { media: "(prefers-color-scheme: dark)", color: "#12110f" },
  ],
};

// İlk boyamadan önce tema, dil ve yön (RTL) sınıfı (yanıp sönme olmasın).
const themeScript = `try{var t=localStorage.getItem("theme");var d=t==="dark"||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);var l=localStorage.getItem("lang");var ok=["tr","en","ar","fa","ku","lzz"];if(l&&ok.indexOf(l)!==-1){document.documentElement.lang=l;document.documentElement.dir=(l==="ar"||l==="fa")?"rtl":"ltr"}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        <PrefsProvider>
          <PwaRegister />
          <AuthProvider>{children}</AuthProvider>
          <NativeNotice />
        </PrefsProvider>
      </body>
    </html>
  );
}
