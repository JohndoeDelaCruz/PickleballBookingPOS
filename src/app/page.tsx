import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Clock3, Images, Mail, MapPin, Moon, Phone, Sun } from "lucide-react";
import { getMembershipPlans, getVenue } from "@/lib/data";
import { getResortPackages, getResortSettings, isResortDayReserved } from "@/lib/resort-data";
import { getResortGallery } from "@/lib/resort-gallery-data";
import { resortPackageTime } from "@/lib/resort";
import { defaultResortPhotos } from "@/lib/resort-gallery";
import { formatHour, localDate, money } from "@/lib/booking";
import { activeCourts } from "@/lib/courts";
import { isPublishedMembershipPlan } from "@/lib/membership";
import { getCounterProducts } from "@/lib/counter-products";
import { CounterProductCard } from "@/components/counter-product-card";
import { LandingMotion } from "@/components/landing-motion";
import { ScheduleOverview } from "@/components/schedule-overview";
import {
  CourtsideJournal,
  PlaySelector,
} from "@/components/editorial-interactions";

import "./landing.css";

const heroPhoto = {
  src: "/images/casa-poolside.webp",
  sizes: "(max-width: 700px) 100vw, (max-width: 1440px) 70vw, 980px",
};

export default async function Home() {
  const [{ venue, ready }, membershipPlans, products, resortReserved, gallery, packages, settings] = await Promise.all([
    getVenue(),
    getMembershipPlans(),
    getCounterProducts(),
    isResortDayReserved(localDate()),
    getResortGallery(),
    getResortPackages().catch(() => null),
    getResortSettings().catch(() => null),
  ]);
  const publishedPlans = membershipPlans.filter(isPublishedMembershipPlan);
  const homepageSummary = publishedPlans[0]?.details.home_summary;
  const sharedMembershipSummary = publishedPlans.every(({ details }) => details.home_summary === homepageSummary)
    ? homepageSummary
    : undefined;
  const annualPrice = publishedPlans.find(({ id }) => id === "annual")?.details.price_cents ?? 0;
  const sixMonthPrice = publishedPlans.find(({ id }) => id === "six-month")?.details.price_cents ?? 0;
  const annualSavings = annualPrice > 0 && sixMonthPrice > 0 ? 2 * sixMonthPrice - annualPrice : 0;
  const photos = gallery?.photos ?? defaultResortPhotos;
  return (
    <LandingMotion>
      <section className="club-hero" aria-labelledby="editorial-title">
        <div className="hero-photo">
          <Image
            className="hero-image"
            {...heroPhoto}
            alt="The swimming pool and shaded seating at the resort"
            fill
            loading="eager"
            fetchPriority="high"
          />
        </div>
        <div className="hero-content">
          <h1 id="editorial-title">
            <span data-title-word="">Stay a little</span>{" "}
            <em data-title-word="">longer.</em>
          </h1>
          <p>Gather by the pool, celebrate a special occasion, or meet friends for a game of pickleball.</p>
          <div className="hero-deck">
            <Link href="/resort" className="hero-reserve-link">Book the resort</Link>
            <a href="https://casa-anastacia.vercel.app/book" className="hero-explore-link">
              Reserve a court <ArrowUpRight size={17} aria-hidden="true" />
            </a>
          </div>
        </div>
        {photos.length > 0 && (
          <a href="#journal" className="hero-gallery"><Images size={17} aria-hidden="true" /> View photos</a>
        )}
      </section>

      <div className="landing-options">
        <section className="landing-packages" id="club" aria-labelledby="packages-title">
          <div className="landing-card-heading">
            <h2 id="packages-title">Resort packages</h2>
            <p>Private stays and events</p>
          </div>
          {!settings || !packages?.length ? (
            <p>Contact the venue for resort packages and rates.</p>
          ) : (
            <ul>
              {packages.map(p => {
                const Icon = p.start_hour + p.duration >= 24 ? Moon : Sun;
                return (
                  <li key={p.id}>
                    <Link href={{ pathname: "/resort", query: { package: p.id } }}>
                      <span className="landing-package-icon"><Icon size={19} aria-hidden="true" /></span>
                      <div>
                        <strong>{p.name}</strong>
                        <span>{resortPackageTime(p)}</span>
                        <span>{p.included_guests} {p.included_guests === 1 ? "guest" : "guests"} included</span>
                      </div>
                      <strong>{money(p.price_cents / 100)}</strong>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {settings && !settings.booking_enabled && <p>Resort reservations are currently closed.</p>}
          <Link href="/resort" className="landing-action">View resort packages <ArrowUpRight size={17} aria-hidden="true" /></Link>
        </section>
        <div id="reserve">
          <ScheduleOverview venue={venue} ready={ready} courtCount={activeCourts(venue.courts).length} resortReserved={resortReserved} />
        </div>
      </div>

      <CourtsideJournal key={gallery?.revision ?? "default"} venueName={venue.name} photos={photos} heroPhoto={heroPhoto} />
      <PlaySelector
        courtRate={venue.hourly_rate ?? 100}
        openRate={venue.open_play_price}
        ready={ready}
        scheduleConfigured={Boolean(venue.schedule_config)}
      />
      {publishedPlans.length > 0 && (
        <section className="membership-home" aria-labelledby="membership-home-title">
          <div className="membership-home-layout">
            <div className="membership-home-intro">
              <h2 id="membership-home-title">Membership <em>plans</em></h2>
              {sharedMembershipSummary && <p>{sharedMembershipSummary}</p>}
              <Link href="/membership" className="landing-action">
                View membership benefits <ArrowUpRight size={19} aria-hidden="true" />
              </Link>
            </div>
            <ul className="membership-home-plans" role="list">
              {publishedPlans.map(({ id, details }) => (
                <li key={id} className="membership-home-plan" data-annual={id === "annual" || undefined}>
                  <h3>{details.plan_name}</h3>
                  <p className="membership-home-price">{money(details.price_cents / 100)}</p>
                  <p className="membership-home-period">{details.price_period}</p>
                  {id === "annual" && annualSavings > 0 && (
                    <p className="membership-home-savings">
                      <strong>Save {money(annualSavings / 100)}</strong> vs. two six-month plans
                    </p>
                  )}
                  {!sharedMembershipSummary && <p className="membership-home-summary">{details.home_summary}</p>}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
      {products.length > 0 && (
        <section className="editorial-counter" aria-labelledby="counter-heading">
          <div>
            <h2 id="counter-heading">At the counter</h2>
            <Link href="/order" className="text-link">My pickup orders <ArrowUpRight size={18} /></Link>
          </div>
          <CounterProductCard products={products} />
        </section>
      )}
      <section className="club-finish" id="visit" aria-labelledby="visit-title">
        <h2 id="visit-title">Plan your <em>visit</em></h2>
        <div className="finish-information">
          <div>
            <h3><MapPin size={18} aria-hidden="true" /> Location</h3>
            <p>{[venue.address, venue.city].filter(Boolean).join(", ") || venue.name}</p>
            {venue.address && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${venue.name} ${venue.address} ${venue.city}`)}`}
                target="_blank" rel="noreferrer">
                Get directions <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            )}
          </div>
          <div>
            <h3><Clock3 size={18} aria-hidden="true" /> Pickleball hours</h3>
            <p>{venue.schedule_config ? "Check the calendar for session times."
              : `${formatHour(venue.opening_hour ?? 6)} – ${formatHour(venue.closing_hour ?? 22)}`}</p>
            {!ready && <small>Sample hours for presentation</small>}
            <Link href="/book">Reserve a court <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </div>
          {(venue.facebook_url || venue.email || venue.phone) && (
            <div>
              <h3><Mail size={18} aria-hidden="true" /> Resort inquiries</h3>
              {venue.email && <a href={`mailto:${venue.email}`}>{venue.email}</a>}
              {venue.phone && <a href={`tel:${venue.phone}`}><Phone size={15} aria-hidden="true" /> {venue.phone}</a>}
              {venue.facebook_url && (
                <a href={venue.facebook_url} target="_blank" rel="noreferrer">
                  Visit our Facebook page <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              )}
            </div>
          )}
        </div>
      </section>
    </LandingMotion>
  );
}
