import type { Metadata } from "next";
import { Archivo_Black, Manrope, DM_Serif_Display } from "next/font/google";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { getSession, getVenueName } from "@/lib/data";
import { getVenueInitial } from "@/lib/venue-brand";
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
export async function generateMetadata(): Promise<Metadata> {
  const venueName = await getVenueName();
  const initial = getVenueInitial(venueName);
  const icon = initial === "R" ? "/icon.svg" : `/venue-icon.svg?initial=${encodeURIComponent(initial)}`;
  return {
    title: {
      default: `${venueName}`,
      template: `%s | ${venueName}`,
    },
    description:
      "Less screen time. More court time. Find your next pickleball game, reserve a court, and make a little time for good company.",
    icons: { icon: { url: icon, type: "image/svg+xml", sizes: "any" } },
  };
}
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [{ user, staff }, venueName] = await Promise.all([getSession(), getVenueName()]);
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body
        className={`${body.variable} ${display.variable} ${serif.variable}`}
      >
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Header signedIn={Boolean(user)} staff={staff} venueName={venueName} />
        {children}
        <Footer staff={staff} venueName={venueName} />
      </body>
    </html>
  );
}
