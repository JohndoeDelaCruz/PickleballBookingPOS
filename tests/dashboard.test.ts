import test from "node:test";
import assert from "node:assert/strict";
import { playerBookingActions, type BookingSummary } from "../src/lib/player-bookings";
import { workspaceSection, workspaceTabLocation, workspaceView } from "../src/lib/workspace";
import { isPlayerPath } from "../src/lib/player";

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
});

test("dashboard route feedback follows resort and staff service pages", () => {
  assert.equal(workspaceView("/admin/resort"), "resort");
  assert.equal(workspaceView("/staff/pickup-orders"), "pickup-orders");
  assert.equal(workspaceView("/staff/paddle-stack"), "paddle-stack");
  assert.equal(workspaceView("/admin"), "calendar");
  assert.equal(workspaceView("/staff", "pos"), "pos");
  assert.equal(isPlayerPath("/resort"), true);
  assert.equal(isPlayerPath("/resort/reservations/example"), true);
  assert.equal(isPlayerPath("/order"), true);
  assert.equal(isPlayerPath("/order/example"), true);
  assert.equal(isPlayerPath("/membership/apply"), true);
  assert.equal(isPlayerPath("/"), false);
});

test("workspace sections keep existing routes and group resort settings separately from stays", () => {
  assert.equal(workspaceSection(workspaceView("/staff"), null), "today");
  assert.equal(workspaceSection(workspaceView("/admin/resort"), null), "bookings");
  assert.equal(workspaceSection(workspaceView("/admin/resort"), "new"), "bookings");
  assert.equal(workspaceSection(workspaceView("/admin/resort"), "settings"), "settings");
  assert.equal(workspaceSection(workspaceView("/staff", "bookings"), null), "bookings");
  assert.equal(workspaceSection(workspaceView("/admin"), null), "bookings");
  assert.equal(workspaceSection(workspaceView("/staff/pickup-orders"), null), "counter");
  assert.equal(workspaceSection(workspaceView("/admin/finance"), null), "reports");
  assert.equal(workspaceSection(workspaceView("/account"), null), "settings");
});
