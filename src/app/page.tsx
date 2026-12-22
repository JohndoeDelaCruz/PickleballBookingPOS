import Link from "next/link";
import Image from "next/image";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { getMembershipPlans, getVenue } from "@/lib/data";
import { isResortDayReserved } from "@/lib/resort-data";
import { formatHour, localDate, money } from "@/lib/booking";
import { activeCourts } from "@/lib/courts";
import { isPublishedMembershipPlan } from "@/lib/membership";
import { getCounterProducts } from "@/lib/counter-products";
import { CounterProductCard } from "@/components/counter-product-card";
import { LandingMotion } from "@/components/landing-motion";
import { ScheduleOverview } from "@/components/schedule-overview";
import {
  ClubMarquee,
  CourtsideJournal,
  PlaySelector,
} from "@/components/editorial-interactions";

export default async function Home() {
  const [{ venue, ready }, membershipPlans, products, resortReserved] = await Promise.all([
    getVenue(), getMembershipPlans(), getCounterProducts(), isResortDayReserved(localDate()),
  ]);
  const publishedPlans = membershipPlans.filter(isPublishedMembershipPlan);
  return (
    <LandingMotion>
      <section className="editorial-opening" aria-labelledby="editorial-title">
        <div className="club-hero">
          <div className="hero-photo">
            <Image
              className="hero-image"
              src="/images/casa-court-pool.webp"
              alt="Casa Anastacia's illuminated pickleball court beside the resort building and swimming pool"
              fill
              preload
              sizes="100vw"
            />
          </div>
          <div className="hero-shade" aria-hidden="true" />
          <div className="hero-content">
            <p className="hero-kicker">PRIVATE RESORT · EVENTS PLACE · PICKLEBALL</p>
            <h1 className="hero-title" id="editorial-title">
              <span className="title-mask">
                <span data-title-word="">Same time</span>
              </span>{" "}
              <span className="title-mask">
                <span data-title-word="">tomorrow?</span>
              </span>
            </h1>
            <div className="hero-deck">
              <div className="hero-actions">
                <Link href="/resort" className="hero-reserve-link">
                  Book the resort <ArrowUpRight size={20} />
                </Link>
                <a href="#reserve" className="hero-explore-link">
                  Reserve a court <ArrowDown size={18} />
                </a>
              </div>
            </div>
          </div>
        </div>
        <div className="hero-reservation" id="reserve">
          <ScheduleOverview venue={venue} ready={ready} courtCount={activeCourts(venue.courts).length} resortReserved={resortReserved} />
        </div>
      </section>
      <div className="editorial-intro" data-slide="up">
        <p>A place to unwind, celebrate and play.</p>
        <a href="#club" className="editorial-text-link">Explore the resort <ArrowUpRight size={18} aria-hidden="true" /></a>
      </div>
      <ClubMarquee venueName={venue.name} />
      <section className="club-manifesto" id="club">
        <div className="manifesto-text">
          <h2 data-slide="up">Relax. Celebrate. Make time to play.</h2>
          <div className="manifesto-copy" data-slide="left">
            <p>
              Our private resort and events place is a space to unwind by the
              pool, celebrate special occasions with family and friends, and
              enjoy a game of pickleball.
            </p>
            <Link href="/resort" className="button button-dark">
              View resort packages <ArrowUpRight size={19} />
            </Link>
          </div>
        </div>
        <div className="manifesto-image" data-slide="right">
          <Image
            src="/images/casa-poolside.webp"
            alt="Shaded outdoor seating beside Casa Anastacia's swimming pool"
            fill
            sizes="(max-width: 750px) 100vw, 47vw"
          />
        </div>
      </section>
      <PlaySelector
        courtRate={venue.hourly_rate ?? 100}
        openRate={venue.open_play_price}
        ready={ready}
        scheduleConfigured={Boolean(venue.schedule_config)}
      />
      {publishedPlans.length > 0 && (
        <section className="container membership-home" aria-labelledby="membership-home-title" data-slide="up">
          <div>
            <h2 id="membership-home-title">Membership plans</h2>
            <ul className="membership-home-plans">
              {publishedPlans.map(({ id, details }) => (
                <li key={id}>
                  <strong>{details.plan_name} · {money(details.price_cents / 100)} / {details.price_period}</strong>
                  <p>{details.home_summary}</p>
                </li>
              ))}
            </ul>
          </div>
          <Link href="/membership" className="button button-lime">
            View membership benefits <ArrowUpRight size={18} />
          </Link>
        </section>
      )}
      {products.length > 0 && (
        <section className="container editorial-counter" aria-labelledby="counter-heading">
          <div>
            <h2 id="counter-heading">At the counter</h2>
            <Link href="/order" className="text-link">My pickup orders <ArrowUpRight size={18} /></Link>
          </div>
          <CounterProductCard products={products} />
        </section>
      )}
      <CourtsideJournal venueName={venue.name} />
      <section className="club-finish" id="visit">
        <div className="finish-call">
          <h2 data-slide="up">See you out there.</h2>
          <div className="finish-actions" data-slide="up">
            <Link href="/resort" className="button button-dark">Book the resort <ArrowUpRight size={18} aria-hidden="true" /></Link>
            <Link href="/book" className="button button-outline">Reserve a court <ArrowUpRight size={18} aria-hidden="true" /></Link>
          </div>
        </div>
        <div className="finish-information" data-slide-group="up">
          <div>
            <span>THE PLACE</span>
            <p>
              {venue.address || "Your venue location, coming soon."}
              {venue.city && (
                <>
                  <br />
                  {venue.city}
                </>
              )}
            </p>
            {venue.address && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${venue.name} ${venue.address} ${venue.city}`)}`}
                target="_blank"
                rel="noreferrer"
              >
                Get directions <ArrowUpRight size={14} />
              </a>
            )}
          </div>
          <div>
            <span>PICKLEBALL HOURS</span>
            <p>
              {venue.schedule_config
                ? "Find your session in the calendar."
                : `${formatHour(venue.opening_hour ?? 6)} — ${formatHour(venue.closing_hour ?? 22)}`}
            </p>
            {!ready && <small>Sample hours for presentation</small>}
          </div>
          <div>
            <span>COURT BOOKINGS</span>
            <p>
              Reserve. Pay by GCash.
              <br />
              We verify. You play.
            </p>
            <Link href="/book">
              Reserve a court <ArrowUpRight size={14} />
            </Link>
          </div>
          {(venue.facebook_url || venue.email || venue.phone) && (
            <div>
              <span>RESORT INQUIRIES</span>
              {venue.facebook_url && (
                <a href={venue.facebook_url} target="_blank" rel="noreferrer">
                  Visit our Facebook page <ArrowUpRight size={14} />
                </a>
              )}
              {venue.email && (
                <a href={`mailto:${venue.email}`}>{venue.email}</a>
              )}
              {venue.phone && <a href={`tel:${venue.phone}`}>{venue.phone}</a>}
            </div>
          )}
        </div>
      </section>
    </LandingMotion>
  );
}
