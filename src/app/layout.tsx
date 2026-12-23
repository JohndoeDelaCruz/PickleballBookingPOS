import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Archivo_Black, DM_Sans, DM_Serif_Display, Manrope } from "next/font/google";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { PlayerNavigation } from "@/components/player-navigation";
import { PlayerServiceWorker } from "@/components/player-service-worker";
import { ToastProvider } from "@/components/toast";
import { getSession, getVenueName } from "@/lib/data";
import { venueLogo } from "@/lib/venue-brand";
import "lenis/dist/lenis.css";
import "./globals.css";
import "./console.css";
import "./editorial.css";
import "./workspace.css";
import "./dashboard.css";

const body = Manrope({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});
const display = Archivo_Black({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
  display: "swap",
});
const serif = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});
const admin = DM_Sans({
  subsets: ["latin"],
  variable: "--font-admin",
  display: "swap",
  preload: false,
});
export async function generateMetadata(): Promise<Metadata> {
  const venueName = await getVenueName();
  return {
    title: {
      default: `${venueName}`,
      template: `%s | ${venueName}`,
    },
    description: `Discover ${venueName}, a private resort and events place with a swimming pool and pickleball court. Plan a visit or reserve your next court session.`,
    icons: { icon: { url: venueLogo.favicon, type: "image/png", sizes: "64x64" }, apple: { url: venueLogo.standard, sizes: "192x192", type: "image/png" } },
  };
}
export const viewport: Viewport = { themeColor: "#f5f4ef", viewportFit: "cover" };
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [{ user, staff }, venueName] = await Promise.all([getSession(), getVenueName()]);
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body
        className={`${body.variable} ${display.variable} ${serif.variable} ${admin.variable}`}
      >
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Header signedIn={Boolean(user)} staff={staff} venueName={venueName} />
        <ToastProvider>{children}</ToastProvider>
        {user && !staff && <Suspense><PlayerNavigation venueName={venueName} /></Suspense>}
        <Footer signedIn={Boolean(user)} staff={staff} venueName={venueName} />
        <PlayerServiceWorker />
      </body>
    </html>
  );
}
