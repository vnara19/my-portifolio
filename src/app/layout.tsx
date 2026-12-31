import { getServerT } from "@/lib/i18n/server";
import { getAppLocale } from "@/lib/i18n/server";
import { LanguageProvider } from "@/lib/i18n/provider";
import { intlLocale } from "@/lib/i18n/locale";

/** Account-localized, dark-only root layout. Browser zoom remains available for accessibility. */
import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import type { ReactNode } from "react";

import { AppToaster } from "@/components/product/app-toaster";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> { const tr=await getServerT(); return {
  title: {
    default: "My Portfolio",
    template: "%s · My Portfolio",
  },
  description: tr("Personal investment tracking."),
  applicationName: "My Portfolio",
  appleWebApp: {capable:true,title:"My Portfolio",statusBarStyle:"black-translucent"},
}; }


export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  colorScheme: "dark",
  themeColor: "#030605",
};

export default async function RootLayout({ children }: { children: ReactNode }) {


  const locale=await getAppLocale();
  return (
    <html
      lang={intlLocale(locale)}
      data-scroll-behavior="smooth"
      className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <LanguageProvider locale={locale}><NuqsAdapter>{children}</NuqsAdapter>
        <AppToaster /></LanguageProvider>
        {process.env.NEXT_PUBLIC_ENABLE_WEB_ANALYTICS === "true" ? <Analytics /> : null}
      </body>
    </html>
  );
}
