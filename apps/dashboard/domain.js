export const STATUS = Object.freeze({
  confirmed: "Confirmed",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  failed: "Failed",
  cancelled: "Cancelled",
});

export function availableSlots(slots, now = new Date()) {
  return slots
    .filter((slot) => slot.isOpen && slot.bookedCount < slot.capacity)
    .filter((slot) => new Date(slot.startsAt) > now)
    .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
}

export function reserveSlot(state, slotId, customer, now = new Date()) {
  const slot = state.slots.find((item) => item.id === slotId);
  if (!slot || !slot.isOpen || new Date(slot.startsAt) <= now) {
    throw new Error("This delivery time is no longer available.");
  }
  if (slot.bookedCount >= slot.capacity) {
    throw new Error("This delivery time is full. Please choose another.");
  }
  const customerName = customer.name.trim();
  const email = customer.email.trim().toLowerCase();
  if (!customerName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter your name and a valid email address.");
  }
  const booking = {
    id: crypto.randomUUID(),
    slotId,
    customerName,
    email,
    phone: customer.phone?.trim() ?? "",
    orderNote: customer.orderNote?.trim() ?? "",
    status: "confirmed",
    createdAt: now.toISOString(),
  };
  slot.bookedCount += 1;
  state.bookings.unshift(booking);
  return booking;
}

export function cancelBooking(state, bookingId) {
  const booking = state.bookings.find((item) => item.id === bookingId);
  if (!booking || booking.status === "cancelled") return false;
  const slot = state.slots.find((item) => item.id === booking.slotId);
  if (slot) slot.bookedCount = Math.max(0, slot.bookedCount - 1);
  booking.status = "cancelled";
  return true;
}

export function changeBookingStatus(state, bookingId, status) {
  if (!Object.hasOwn(STATUS, status)) throw new Error("Unknown booking status.");
  const booking = state.bookings.find((item) => item.id === bookingId);
  if (!booking || booking.status === "cancelled") return false;
  booking.status = status;
  return true;
}

export function seedState(now = new Date()) {
  const day = (offset, hour) => {
    const date = new Date(now);
    date.setDate(date.getDate() + offset);
    date.setHours(hour, 0, 0, 0);
    return date.toISOString();
  };
  const slots = [
    { id: "slot-a", startsAt: day(1, 10), endsAt: day(1, 11), capacity: 8, bookedCount: 2, isOpen: true },
    { id: "slot-b", startsAt: day(1, 13), endsAt: day(1, 14), capacity: 8, bookedCount: 0, isOpen: true },
    { id: "slot-c", startsAt: day(1, 16), endsAt: day(1, 17), capacity: 8, bookedCount: 1, isOpen: true },
    { id: "slot-d", startsAt: day(2, 10), endsAt: day(2, 11), capacity: 8, bookedCount: 1, isOpen: true },
    { id: "slot-e", startsAt: day(2, 13), endsAt: day(2, 14), capacity: 8, bookedCount: 1, isOpen: true },
    { id: "slot-f", startsAt: day(3, 16), endsAt: day(3, 17), capacity: 8, bookedCount: 0, isOpen: true },
  ];
  const bookings = [
    ["Maya Sharma", "maya@example.com", "slot-a", "confirmed"],
    ["Arjun Patel", "arjun@example.com", "slot-a", "out_for_delivery"],
    ["Isha Rao", "isha@example.com", "slot-c", "confirmed"],
    ["Dev Mehta", "dev@example.com", "slot-d", "delivered"],
    ["Anaya Singh", "anaya@example.com", "slot-e", "confirmed"],
  ].map(([customerName, email, slotId, status], index) => ({
    id: "demo-" + (index + 1),
    slotId,
    customerName,
    email,
    phone: "",
    orderNote: "",
    status,
    createdAt: now.toISOString(),
  }));
  return { merchant: { name: "Cedar & Crumb", timezone: "Asia/Kolkata" }, slots, bookings };
}
