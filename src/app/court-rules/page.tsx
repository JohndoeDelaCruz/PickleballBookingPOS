import type { Metadata } from "next";
import Link from "next/link";
import {
  Clock3,
  Users,
  CircleDot,
  CalendarDays,
  Footprints,
  CloudRain,
  ArrowUpRight,
} from "lucide-react";
import booking from "@/components/booking-layout.module.css";
import { GuidePage } from "@/components/guide-page";
import { activeCourts } from "@/lib/courts";
import { playerOpenPlayBookingPath } from "@/lib/player";
import { getVenue } from "@/lib/data";
import {
  equipmentPackageLabel,
  money,
  openPlayCapacityLabel,
} from "@/lib/booking";

export const metadata: Metadata = {
  title: "Court rules",
  description:
    "Court time, player capacity, equipment rental, etiquette, weather, and safety rules.",
};

export default async function CourtRulesPage() {
  const { venue } = await getVenue();
  const hasOpenPlay = Boolean(venue.schedule_config || venue.open_play_enabled);
  const sections = [
    {
      id: "court-time",
      icon: Clock3,
      title: "Court time",
      rules: [
        <>Please arrive <strong>10 minutes early</strong> for your booking.</>,
        "We book courts by the hour. Start and finish on time, then leave the court for the next players.",
        "If the court is free, you may start up to 10 minutes early.",
        <>If the next players don’t show up, you may continue for <strong>10 minutes only</strong>. To play longer, book an extension if the court is available.</>,
      ],
    },
    {
      id: "court-capacity",
      icon: Users,
      title: "Court capacity",
      rules: [
        venue.schedule_config
          ? <>For <strong>private bookings</strong>, follow the player limit shown for your court time.</>
          : <>Private bookings allow up to <strong>{venue.private_court_capacity} {venue.private_court_capacity === 1 ? "player" : "players"} per court</strong>.</>,
        ...(hasOpenPlay ? [
          <><strong>Open play</strong> · {venue.schedule_config
            ? "Check the player limit for each session before booking."
            : `${openPlayCapacityLabel(venue.open_play_capacity, activeCourts(venue.courts).length)}.`}
            {" "}Players share the courts and rotate between games.</>,
        ] : []),
      ],
    },
    {
      id: "equipment-rental",
      icon: CircleDot,
      title: "Equipment rental",
      rules: [
        <>Paddles cost <strong>{money(venue.equipment_rental_price)} each per {venue.equipment_rental_hourly ? "hour" : "session"}</strong>. Each set includes {equipmentPackageLabel(venue.equipment_ball_count)}.</>,
        "Return all borrowed equipment after you play.",
        <>A <strong>₱150 replacement fee</strong> applies to lost or intentionally damaged paddles.</>,
      ],
    },
    {
      id: "court-etiquette",
      icon: Footprints,
      title: "Court etiquette",
      rules: [
        "Wear proper athletic shoes.",
        "Keep the court clean and put trash in the bins.",
        "No smoking or alcoholic drinks inside the court.",
        "Respect other players, staff, and officials. Use appropriate language and practice good sportsmanship.",
        "Supervise children at all times.",
      ],
    },
    {
      id: "weather-safety",
      icon: CloudRain,
      title: "Weather & safety",
      rules: [
        "Play at your own risk.",
        "Management may suspend play due to rain or unsafe court conditions.",
        <>Report accidents or damaged equipment to staff <strong>immediately</strong>.</>,
      ],
    },
  ];

  return (
    <GuidePage
      label="Court rules"
      sections={sections.map(({ rules, ...section }) => ({
        ...section,
        content: <ul>{rules.map((rule, i) => <li key={i}>{rule}</li>)}</ul>,
      }))}
      footer={(
        <>
          <h2>Play fair. Play safe. <em>Have fun!</em></h2>
          <p>Thank you for choosing {venue.name}.</p>
        </>
      )}
    >
      <h1>Court <em>rules</em></h1>
      <div className={booking.actions}>
        <Link href="/book"><CalendarDays size={17} aria-hidden="true" /> Book a court</Link>
        {hasOpenPlay && (
          <Link href={playerOpenPlayBookingPath}>Open play <ArrowUpRight size={16} aria-hidden="true" /></Link>
        )}
      </div>
    </GuidePage>
  );
}
