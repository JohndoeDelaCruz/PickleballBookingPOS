import test from "node:test";
import assert from "node:assert/strict";
import { playerBookingActions, type BookingSummary } from "../src/lib/player-bookings";
import { workspaceTabLocation, workspaceView } from "../src/lib/workspace";
import { isPlayerPath } from "../src/lib/player";
import { resortStayFilters } from "../src/lib/resort";
import { calendarRange, calendarTrends, chartDates, collectionScale, overviewWeek } from "../src/lib/overview-trends";
import { demoData } from "../src/lib/demo";
import { dayKey, reportFor } from "../src/lib/pos";

test("overview aligns the Manila reporting week and keeps missing trends distinct from zero", () => {
  const data = demoData();
  const date = "2027-01-02";
  assert.equal(overviewWeek(data, date, false), null);
  data.overviewTrends = {
    net: [-12000, 0, 30000, 0, 0, 0, 500], retail: Array(7).fill(0),
    reservations: [2, 4, 1, 0, 0, 2, 3], balances: Array(31).fill(0),
  };
  const week = overviewWeek(data, date, false)!;
  assert.equal(week.length, 7);
  assert.deepEqual(week[0], { day: "2026-12-27", net: -12000, retail: 0, reservations: 2 });
  assert.deepEqual(week[6], { day: date, net: 500, retail: 0, reservations: 3 });
  data.overviewTrends.net.pop();
  assert.equal(overviewWeek(data, date, false), null);
});

test("monthly charts split calendar weeks on Mondays and handle leap days and partial weeks", () => {
  assert.deepEqual(chartDates("2024-02-29", "monthly"), [
    "2024-02-01", "2024-02-05", "2024-02-12", "2024-02-19", "2024-02-26",
  ]);
  assert.deepEqual(chartDates("2026-02-18", "monthly"), [
    "2026-02-01", "2026-02-02", "2026-02-09", "2026-02-16", "2026-02-23",
  ]);
  assert.equal(chartDates("2021-02-01", "monthly").length, 4);
  assert.equal(chartDates("2026-03-31", "monthly").length, 6);
  assert.deepEqual(calendarRange("2026-12-27", "monthly"), { start: "2026-12-01", end: "2027-01-01" });
});

test("monthly and yearly graphs use Manila receipt dates, refund dates and reservation play dates", () => {
  const records = {
    payments: [
      { created_at: "2023-12-31T16:00:00Z", amount_cents: 125 },
      { created_at: "2024-02-04T15:59:59Z", amount_cents: 300 },
      { created_at: "2024-12-31T16:00:00Z", amount_cents: 999 },
    ],
    refunds: [{ created_at: "2024-02-04T16:00:00Z", amount_cents: 150 }],
    sales: [{ created_at: "2024-02-29T15:59:59Z", total_cents: 210 }],
    bookings: ["2024-01-31", "2024-02-29", "2024-03-01", "2024-12-31"].map(booking_date => ({ booking_date })),
  };
  const month = calendarTrends("2024-02-12", "monthly", records);
  assert.deepEqual(month.map(d => d.net), [300, -150, 0, 0, 0]);
  assert.deepEqual(month[4], { day: "2024-02-26", net: 0, retail: 210, reservations: 1 });
  const year = calendarTrends("2024-12-31", "yearly", records);
  assert.equal(year.length, 12);
  assert.equal(year[0].net, 125);
  assert.deepEqual(year[1], { day: "2024-02-01", net: 150, retail: 210, reservations: 1 });
  assert.deepEqual(year[11], { day: "2024-12-01", net: 0, retail: 0, reservations: 1 });
});

test("collection scale includes zero and keeps refunds below it", () => {
  for (const series of [[0, 0], [-250, -10], [-300, 600], [2, 2], [0, 11999999]]) {
    const scale = collectionScale(series);
    assert.ok(scale.ticks.includes(0));
    for (const value of series) {
      assert.ok(scale.y(value) >= 0 && scale.y(value) <= 100);
      if (value < 0) assert.ok(scale.y(value) > scale.y(0));
    }
  }
});

test("the demo's chart totals follow the sample transactions and confirmed bookings", () => {
  const data = demoData();
  const day = dayKey(data.shifts[0].opened_at);
  const week = overviewWeek(data, day, true)!;
  assert.equal(new Set(week.map(d => d.reservations)).size, 6);
  for (const entry of week) {
    const report = reportFor(data, entry.day);
    assert.equal(entry.net, report.net);
    assert.equal(entry.retail, report.retail);
    assert.equal(entry.reservations, data.bookings.filter(b => b.booking_date === entry.day && b.status === "confirmed").length);
  }
  data.payments[0].amount_cents += 100;
  assert.equal(overviewWeek(data, day, true)![6].net, week[6].net + 100);
});

const now = Date.parse("2026-12-05T04:00:00Z");
const confirmed: BookingSummary = {
  id: "confirmed",
  court_id: 1,
  booking_type: "court",
  participant_count: 1,
  booking_date: "2026-12-05",
  start_hour: 14,
  duration: 1,
  total_amount: 100,
  payment_option: "full",
  initial_payment_amount: 100,
  paid_amount: 100,
  status: "confirmed",
  hold_expires_at: null,
};

const hold: BookingSummary = {
  ...confirmed,
  id: "held",
  status: "awaiting_payment",
  paid_amount: 0,
  hold_expires_at: new Date(now).toISOString(),
};

test("player overview drops the payment action at the exact expiry and retains other bookings", () => {
  const before = playerBookingActions([hold, confirmed], hold, now - 1);
  assert.equal(before.payment, hold);
  assert.equal(before.expired, null);
  const after = playerBookingActions([hold, confirmed], hold, now);
  assert.equal(after.payment, undefined);
  assert.equal(after.expired, hold);
  assert.deepEqual(after.upcoming, [confirmed]);
  assert.equal(after.next, confirmed);
});

test("player overview continues with the next payment when the first hold expires", () => {
  const pending = { ...hold, id: "second", hold_expires_at: new Date(now + 60_000).toISOString() };
  const result = playerBookingActions([hold, pending], hold, now);
  assert.equal(result.payment, pending);
  assert.equal(result.expired, null);
});

test("staff review navigation keeps reservation filters in history and clears them on other tabs", () => {
  const reservations = "https://example.test/staff?tab=bookings&date=2026-12-05&scope=day&q=RLY-123";
  const review = workspaceTabLocation(reservations, "bookings", true);
  assert.equal(review, `${reservations}&review=1`);
  assert.equal(workspaceTabLocation(review, "bookings"), reservations);
  assert.equal(workspaceTabLocation(review, "overview"), "https://example.test/staff?tab=overview&date=2026-12-05");
  assert.equal(workspaceTabLocation(review, "bookings", true), review);
  const inventory = "https://example.test/staff?tab=inventory&date=2026-12-05&stock=low";
  assert.equal(workspaceTabLocation(inventory, "inventory"), inventory);
  assert.equal(workspaceTabLocation(inventory, "overview"), "https://example.test/staff?tab=overview&date=2026-12-05");
});

test("upcoming stays use Manila checkout time and UTC payment deadlines across the year boundary", () => {
  const before = resortStayFilters(new Date("2026-12-31T15:59:59Z"));
  const midnight = resortStayFilters(new Date("2026-12-31T16:00:00Z"));
  assert.equal(before.localNow, "2026-12-31T23:59:59");
  assert.equal(midnight.localNow, "2027-01-01T00:00:00");
  assert.equal(midnight.active,
    "status.in.(confirmed,awaiting_verification),and(status.eq.awaiting_payment,hold_expires_at.gt.2026-12-31T16:00:00.000Z)");
});

test("dashboard route feedback follows resort and staff service pages", () => {
  assert.equal(workspaceView("/admin/resort"), "resort");
  assert.equal(workspaceView("/admin/resort/example-booking"), "resort");
  assert.equal(workspaceView("/admin/court-reservations/example-booking"), "bookings");
  assert.equal(workspaceView("/staff/pickup-orders"), "pickup-orders");
  assert.equal(workspaceView("/staff/paddle-stack"), "paddle-stack");
  assert.equal(workspaceView("/admin"), "calendar");
  assert.equal(workspaceView("/staff", "pos"), "pos");
  assert.equal(isPlayerPath("/resort"), true);
  assert.equal(isPlayerPath("/court-rules"), true);
  assert.equal(isPlayerPath("/privacy"), true);
  assert.equal(isPlayerPath("/terms"), true);
  assert.equal(isPlayerPath("/resort/reservations/example"), true);
  assert.equal(isPlayerPath("/membership"), true);
  assert.equal(isPlayerPath("/membership/apply"), true);
  assert.equal(isPlayerPath("/staff/memberships"), false);
  assert.equal(isPlayerPath("/"), false);
});
