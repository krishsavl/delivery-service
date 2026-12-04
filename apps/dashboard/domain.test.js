import test from "node:test";
import assert from "node:assert/strict";
import { availableSlots, cancelBooking, changeBookingStatus, reserveSlot, seedState } from "./domain.js";

const clock = new Date("2026-12-04T00:00:00.000Z");

test("availability hides full and closed slots", () => {
  const state = seedState(clock);
  state.slots[1].bookedCount = state.slots[1].capacity;
  state.slots[2].isOpen = false;
  const result = availableSlots(state.slots, clock);
  assert.equal(result.some((slot) => slot.id === "slot-b"), false);
  assert.equal(result.some((slot) => slot.id === "slot-c"), false);
  assert.equal(result.length, 4);
});

test("a booking consumes exactly one place", () => {
  const state = seedState(clock);
  const before = state.slots[0].bookedCount;
  const booking = reserveSlot(state, "slot-a", { name: "  Sam Lee ", email: "SAM@EXAMPLE.COM" }, clock);
  assert.equal(state.slots[0].bookedCount, before + 1);
  assert.equal(booking.customerName, "Sam Lee");
  assert.equal(booking.email, "sam@example.com");
  assert.equal(state.bookings[0].id, booking.id);
});

test("a full or missing slot cannot be reserved", () => {
  const state = seedState(clock);
  state.slots[1].bookedCount = state.slots[1].capacity;
  assert.throws(() => reserveSlot(state, "slot-b", { name: "Sam", email: "sam@example.com" }, clock), /full/);
  assert.throws(() => reserveSlot(state, "missing", { name: "Sam", email: "sam@example.com" }, clock), /no longer available/);
});

test("customer details must include a name and valid email", () => {
  const state = seedState(clock);
  assert.throws(() => reserveSlot(state, "slot-a", { name: " ", email: "bad" }, clock), /valid email/);
  assert.equal(state.slots[0].bookedCount, 2);
});

test("cancellation releases capacity once", () => {
  const state = seedState(clock);
  const booking = reserveSlot(state, "slot-a", { name: "Sam", email: "sam@example.com" }, clock);
  const count = state.slots[0].bookedCount;
  assert.equal(cancelBooking(state, booking.id), true);
  assert.equal(cancelBooking(state, booking.id), false);
  assert.equal(state.slots[0].bookedCount, count - 1);
  assert.equal(booking.status, "cancelled");
});

test("delivery status changes are validated", () => {
  const state = seedState(clock);
  assert.equal(changeBookingStatus(state, "demo-1", "delivered"), true);
  assert.equal(state.bookings.find((booking) => booking.id === "demo-1").status, "delivered");
  assert.throws(() => changeBookingStatus(state, "demo-1", "mystery"), /Unknown/);
});
