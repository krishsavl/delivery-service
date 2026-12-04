import { availableSlots, reserveSlot } from "./domain.js";
import { loadState, saveState } from "./store.js";

const state = loadState();
const $ = (selector) => document.querySelector(selector);
let selectedSlotId = null;

function esc(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] || char);
}

function dateParts(value) {
  const date = new Date(value);
  return {
    day: new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date),
    date: new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" }).format(date),
    time: new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date),
  };
}

function renderSlots() {
  const slots = availableSlots(state.slots);
  $("#customer-slots").innerHTML = slots.length ? slots.map((slot) => {
    const date = dateParts(slot.startsAt);
    return '<button type="button" class="customer-slot ' + (slot.id === selectedSlotId ? "selected" : "") + '" data-select-slot="' + esc(slot.id) + '"><span><span class="slot-date">' + esc(date.day) + ', ' + esc(date.date) + '</span><strong>' + esc(date.time) + '</strong></span><span class="slot-spots">' + (slot.capacity - slot.bookedCount) + ' left</span></button>';
  }).join("") : '<p class="empty-inline">No delivery times are available right now. Please check back soon.</p>';
}

$("#customer-slots").addEventListener("click", (event) => {
  const button = event.target.closest("[data-select-slot]");
  if (!button) return;
  selectedSlotId = button.dataset.selectSlot;
  renderSlots();
  $("#customer-form").classList.remove("hidden");
  $("#booking-error").textContent = "";
});

$("#customer-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    const booking = reserveSlot(state, selectedSlotId, {
      name: form.get("name"),
      email: form.get("email"),
      phone: form.get("phone"),
      orderNote: form.get("orderNote"),
    });
    saveState(state);
    const slot = state.slots.find((item) => item.id === booking.slotId);
    const date = dateParts(slot.startsAt);
    $("#success-detail").textContent = "We’ve reserved " + date.day + ", " + date.date + " at " + date.time + " for " + booking.customerName + ".";
    $("#customer-form").classList.add("hidden");
    $("#customer-slots").classList.add("hidden");
    $(".booking-step").classList.add("hidden");
    $("#booking-success").classList.remove("hidden");
  } catch (error) {
    $("#booking-error").textContent = error.message;
    renderSlots();
  }
});

$("#book-another").addEventListener("click", () => {
  selectedSlotId = null;
  $("#customer-form").reset();
  $("#customer-form").classList.add("hidden");
  $("#booking-success").classList.add("hidden");
  $("#customer-slots").classList.remove("hidden");
  $(".booking-step").classList.remove("hidden");
  renderSlots();
});

renderSlots();
