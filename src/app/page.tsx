import Link from "next/link";
import Image from "next/image";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { getMembershipPlans, getVenue } from "@/lib/data";
import { isResortDayReserved } from "@/lib/resort-data";
import { getResortGallery } from "@/lib/resort-gallery-data";
import { defaultResortPhotos } from "@/lib/resort-gallery";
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
  const [{ venue, ready }, membershipPlans, products, resortReserved, gallery] = await Promise.all([
    getVenue(), getMembershipPlans(), getCounterProducts(), isResortDayReserved(localDate()), getResortGallery(),
  ]);
  const publishedPlans = membershipPlans.filter(isPublishedMembershipPlan);
  const homepageSummary = publishedPlans[0]?.details.home_summary;
  const sharedMembershipSummary = publishedPlans.every(({ details }) => details.home_summary === homepageSummary)
    ? homepageSummary
    : undefined;
  const annualPrice = publishedPlans.find(({ id }) => id === "annual")?.details.price_cents ?? 0;
  const sixMonthPrice = publishedPlans.find(({ id }) => id === "six-month")?.details.price_cents ?? 0;
  const annualSavings = annualPrice > 0 && sixMonthPrice > 0 ? 2 * sixMonthPrice - annualPrice : 0;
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
                <span data-title-word="">stay a little</span>
              </span>{" "}
              <span className="title-mask">
                <em data-title-word="">longer</em>
              </span>
            </h1>
            <div className="hero-deck">
              <div className="hero-actions">
                <Link href="/resort" className="hero-reserve-link">
                  Book the resort
                </Link>
                <a href="https://casa-anastacia.vercel.app/book" className="hero-explore-link">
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
      <div className="editorial-intro" data-slide-group="left">
        <span className="editorial-label">
          A LITTLE TIME AWAY.{" "}
          <br />
          A DAY TO REMEMBER.
        </span>
        <p>
          A place to unwind,
          <br />
          celebrate and play.
        </p>
        <a href="#club" aria-label="Explore the resort">
          <ArrowUpRight size={30} />
        </a>
      </div>
      <ClubMarquee venueName={venue.name} />
      <section className="club-manifesto" id="club">
        <div className="manifesto-text">
          <h2 data-slide-group="left">
            {["Relax.", "Celebrate.", "Make time", "to play."].map(
              (line, i) => (
                <span
                  className={`manifesto-word ${i === 3 ? "manifesto-last" : ""}`}
                  key={line}
                >
                  {line}
                </span>
              ),
            )}
          </h2>
          <div className="manifesto-copy" data-slide="left">
            <span>This is {venue.name}.</span>
            <p>
              Our private resort and events place is a space to unwind by the
              pool, celebrate special occasions with family and friends, and
              enjoy a game of pickleball.
            </p>
            <Link href="/resort">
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
          <div>
            <span>YOUR TIME AWAY</span>
            <strong>
              Room to unwind.
              <br />
              Space to play.
            </strong>
          </div>
        </div>
      </section>
      <PlaySelector
        courtRate={venue.hourly_rate ?? 100}
        openRate={venue.open_play_price}
        ready={ready}
        scheduleConfigured={Boolean(venue.schedule_config)}
      />
      {publishedPlans.length > 0 && (
        <section className="membership-home" aria-labelledby="membership-home-title" data-slide="up">
          <div className="membership-home-layout">
            <div className="membership-home-intro">
              <span className="membership-home-category">Pickleball</span>
              <h2 id="membership-home-title">Membership <em>plans</em></h2>
              {sharedMembershipSummary && <p>{sharedMembershipSummary}</p>}
              <Link href="/membership" className="button button-lime">
                View membership benefits <ArrowUpRight size={19} aria-hidden="true" />
              </Link>
            </div>
            <ul className="membership-home-plans" role="list">
              {publishedPlans.map(({ id, details }) => (
                <li key={id} className="membership-home-plan" data-annual={id === "annual" || undefined}>
                  <div className="membership-home-plan-heading">
                    <h3>{details.plan_name}</h3>
                    {id === "annual" && annualSavings > 0 && (
                      <p className="membership-home-savings">
                        <strong>Save {money(annualSavings / 100)}</strong>
                        <small>vs. two six-month plans</small>
                      </p>
                    )}
                  </div>
                  <p className="membership-home-price">{money(details.price_cents / 100)}</p>
                  <p className="membership-home-period">{details.price_period}</p>
                  {!sharedMembershipSummary && <p className="membership-home-summary">{details.home_summary}</p>}
                </li>
              ))}
            </ul>
          </div>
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
      <CourtsideJournal key={gallery?.revision ?? "default"} venueName={venue.name} photos={gallery?.photos ?? defaultResortPhotos} />
      <section className="club-finish" id="visit">
        <div className="finish-topline">
          <span className="editorial-label">
            LESS “WE SHOULD.” MORE “SEE YOU THERE.”
          </span>
          <span>YOUR NEXT GETAWAY IS WAITING.</span>
        </div>
        <div className="finish-call">
          <h2 data-slide="left">
            See you
            <br />
            out there.
          </h2>
          <Link
            href="/book"
            className="finish-arrow"
            data-slide="right"
            aria-label="Book your next court session"
          >
            <ArrowUpRight strokeWidth={1} size={100} />
          </Link>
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
