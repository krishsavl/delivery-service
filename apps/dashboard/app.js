import { availableSlots, cancelBooking, changeBookingStatus, STATUS } from "./domain.js";
import { loadState, saveState } from "./store.js";

const state = loadState();
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
let activeFilter = "all";
let searchTerm = "";
let toastTimer;

function esc(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function dateParts(value) {
  const date = new Date(value);
  return {
    day: new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" }).format(date),
    weekday: new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(date),
    date: new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long" }).format(date),
    time: new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date),
  };
}

function slotFor(id) {
  return state.slots.find((slot) => slot.id === id);
}

function initials(name) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
}

function avatarColor(name) {
  const colors = [["#e8f1eb", "#4b8061"], ["#f4eaf0", "#986383"], ["#e9edf8", "#5d6a9c"], ["#f7eee2", "#9c7543"]];
  const value = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % colors.length;
  return "background:" + colors[value][0] + ";color:" + colors[value][1];
}

function statusLabel(status) {
  return STATUS[status] || "Unknown";
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function persist() {
  saveState(state);
  render();
}

function renderOverview() {
  const now = new Date();
  const openSlots = availableSlots(state.slots, now);
  const todayKey = now.toDateString();
  const todayBookings = state.bookings.filter((booking) => {
    const slot = slotFor(booking.slotId);
    return slot && new Date(slot.startsAt).toDateString() === todayKey && booking.status !== "cancelled";
  });
  const todayTransit = todayBookings.filter((booking) => booking.status === "out_for_delivery").length;
  $("#metric-today").textContent = todayBookings.length;
  $("#metric-capacity").textContent = openSlots.reduce((total, slot) => total + slot.capacity - slot.bookedCount, 0);
  $("#metric-transit").textContent = todayTransit;
  $("#metric-slots").textContent = openSlots.length;
  $("#nav-booking-count").textContent = state.bookings.filter((booking) => booking.status !== "cancelled").length;
  $("#today-label").textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(now).toUpperCase();

  const list = openSlots.slice(0, 5);
  $("#upcoming-slots").innerHTML = list.length ? list.map((slot) => {
    const date = dateParts(slot.startsAt);
    const end = dateParts(slot.endsAt);
    const percent = Math.min(100, Math.round(slot.bookedCount / slot.capacity * 100));
    const fullness = percent >= 100 ? "full" : percent >= 75 ? "near-full" : "";
    return '<div class="schedule-item"><div class="schedule-date">' + esc(date.day) + '<small>' + esc(date.weekday) + '</small></div><div class="schedule-time">' + esc(date.time) + '<small>until ' + esc(end.time) + '</small></div><div><div class="capacity-copy">' + slot.bookedCount + ' of ' + slot.capacity + ' booked</div><div class="capacity-track"><div class="capacity-fill ' + fullness + '" style="width:' + percent + '%"></div></div></div><div class="capacity-number">' + (slot.capacity - slot.bookedCount) + ' left</div></div>';
  }).join("") : '<div class="empty-inline">No upcoming slots. Add a delivery time to get started.</div>';

  const latest = [...state.bookings].filter((booking) => booking.status !== "cancelled").slice(0, 4);
  $("#recent-bookings").innerHTML = latest.length ? latest.map((booking) => {
    const slot = slotFor(booking.slotId);
    const date = slot ? dateParts(slot.startsAt) : null;
    return '<div class="activity-item"><span class="customer-avatar" style="' + avatarColor(booking.customerName) + '">' + esc(initials(booking.customerName)) + '</span><span class="customer-copy"><strong>' + esc(booking.customerName) + '</strong><small>' + (date ? esc(date.day + " · " + date.time) : "Slot removed") + '</small></span><span class="mini-status">' + esc(statusLabel(booking.status)) + '</span></div>';
  }).join("") : '<div class="empty-inline">Your new bookings will show up here.</div>';
}

function renderSlots() {
  const slots = [...state.slots].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
  $("#all-slots").innerHTML = slots.length ? slots.map((slot) => {
    const date = dateParts(slot.startsAt);
    const end = dateParts(slot.endsAt);
    const percent = Math.min(100, Math.round(slot.bookedCount / slot.capacity * 100));
    const fullness = percent >= 100 ? "full" : percent >= 75 ? "near-full" : "";
    const closed = !slot.isOpen || new Date(slot.startsAt) <= new Date();
    return '<article class="slot-card"><div class="slot-card-top"><div><div class="slot-day">' + esc(date.weekday) + ', ' + esc(date.date) + '</div><div class="slot-time-label">' + esc(date.time) + ' – ' + esc(end.time) + '</div></div><button class="slot-menu" data-toggle-slot="' + esc(slot.id) + '" aria-label="' + (closed ? "Open" : "Close") + ' slot">' + (closed ? "○" : "···") + '</button></div><div class="slot-card-bottom"><div class="capacity-track"><div class="capacity-fill ' + fullness + '" style="width:' + percent + '%"></div></div><span class="slot-count">' + slot.bookedCount + ' / ' + slot.capacity + '</span><span class="slot-open ' + (closed ? "closed" : "") + '">' + (closed ? "Closed" : "Open") + '</span></div></article>';
  }).join("") : '<div class="empty-panel">No delivery slots yet. Add your first time above.</div>';
}

function visibleBookings() {
  const term = searchTerm.toLowerCase();
  return [...state.bookings]
    .filter((booking) => activeFilter === "all" ? true : booking.status === activeFilter)
    .filter((booking) => {
      const slot = slotFor(booking.slotId);
      const text = [booking.customerName, booking.email, booking.id, slot ? dateParts(slot.startsAt).day : ""].join(" ").toLowerCase();
      return text.includes(term);
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function renderBookings() {
  const bookings = visibleBookings();
  $("#count-all").textContent = state.bookings.length;
  $("#booking-rows").innerHTML = bookings.map((booking) => {
    const slot = slotFor(booking.slotId);
    const date = slot ? dateParts(slot.startsAt) : null;
    const id = booking.id.startsWith("demo-") ? booking.id.toUpperCase() : "DM-" + booking.id.slice(0, 6).toUpperCase();
    const options = Object.entries(STATUS).map(([value, label]) => '<option value="' + value + '" ' + (booking.status === value ? "selected" : "") + '>' + esc(label) + '</option>').join("");
    return '<tr><td><div class="table-customer"><span class="customer-avatar" style="' + avatarColor(booking.customerName) + '">' + esc(initials(booking.customerName)) + '</span><span><strong>' + esc(booking.customerName) + '</strong><small>' + esc(booking.email) + '</small></span></div></td><td><span class="booking-time">' + (date ? esc(date.weekday + ", " + date.date) : "Slot removed") + '<small>' + (date ? esc(date.time) : "") + '</small></span></td><td><span class="order-label">#' + esc(id) + '</span></td><td><select class="status-select status-' + esc(booking.status) + '" data-status="' + esc(booking.id) + '" aria-label="Update ' + esc(booking.customerName) + ' booking status">' + options + '</select></td><td><button class="row-more" data-cancel-booking="' + esc(booking.id) + '" aria-label="Cancel ' + esc(booking.customerName) + ' booking" title="Cancel booking">×</button></td></tr>';
  }).join("");
  $("#bookings-empty").classList.toggle("hidden", bookings.length > 0);
}

function render() {
  $("#merchant-name").textContent = state.merchant.name;
  renderOverview();
  renderSlots();
  renderBookings();
}

function setView(name) {
  const titles = { overview: "Overview", bookings: "Bookings", slots: "Delivery slots" };
  $$(".view").forEach((view) => view.classList.toggle("hidden", view.id !== name + "-view"));
  $$(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === name));
  $("#crumb-title").textContent = titles[name] || "Overview";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

$$("[data-view]").forEach((button) => button.addEventListener("click", () => setView(button.dataset.view)));
$$("[data-action='new-slot']").forEach((button) => button.addEventListener("click", () => {
  const input = $('#slot-form [name="startsAt"]');
  const min = new Date(Date.now() + 60_000);
  input.min = new Date(min.getTime() - min.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  $("#slot-error").textContent = "";
  $("#slot-modal").showModal();
}));
$$("[data-close-modal]").forEach((button) => button.addEventListener("click", () => $("#slot-modal").close()));
$("#slot-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const startsAt = new Date(form.get("startsAt"));
  const duration = Number(form.get("duration"));
  const capacity = Number(form.get("capacity"));
  if (!Number.isFinite(startsAt.getTime()) || startsAt <= new Date()) {
    $("#slot-error").textContent = "Choose a future date and time.";
    return;
  }
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) {
    $("#slot-error").textContent = "Capacity must be between 1 and 500.";
    return;
  }
  const endsAt = new Date(startsAt.getTime() + duration * 60_000);
  const overlaps = state.slots.some((slot) => slot.isOpen && startsAt < new Date(slot.endsAt) && endsAt > new Date(slot.startsAt));
  if (overlaps) {
    $("#slot-error").textContent = "This time overlaps another open delivery slot.";
    return;
  }
  state.slots.push({ id: crypto.randomUUID(), startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), capacity, bookedCount: 0, isOpen: true });
  $("#slot-modal").close();
  event.currentTarget.reset();
  persist();
  showToast("Delivery slot created.");
});

$("#booking-search").addEventListener("input", (event) => {
  searchTerm = event.currentTarget.value.trim();
  renderBookings();
});
$$("[data-filter]").forEach((button) => button.addEventListener("click", () => {
  activeFilter = button.dataset.filter;
  $$("[data-filter]").forEach((item) => item.classList.toggle("selected", item === button));
  renderBookings();
}));
$("#booking-rows").addEventListener("change", (event) => {
  const id = event.target.dataset.status;
  if (!id) return;
  const updated = event.target.value === "cancelled" ? cancelBooking(state, id) : changeBookingStatus(state, id, event.target.value);
  if (updated) {
    persist();
    showToast(event.target.value === "cancelled" ? "Booking cancelled." : "Booking status updated.");
  }
});
$("#booking-rows").addEventListener("click", (event) => {
  const button = event.target.closest("[data-cancel-booking]");
  if (!button || !window.confirm("Cancel this booking and release its place?")) return;
  if (cancelBooking(state, button.dataset.cancelBooking)) {
    persist();
    showToast("Booking cancelled and capacity released.");
  }
});
$("#all-slots").addEventListener("click", (event) => {
  const button = event.target.closest("[data-toggle-slot]");
  if (!button) return;
  const slot = slotFor(button.dataset.toggleSlot);
  if (!slot) return;
  if (slot.bookedCount > 0 && slot.isOpen && !window.confirm("Close this slot to new bookings? Existing bookings will stay in place.")) return;
  slot.isOpen = !slot.isOpen;
  persist();
  showToast(slot.isOpen ? "Slot opened to bookings." : "Slot closed to new bookings.");
});
$(".tip-close").addEventListener("click", () => $("#getting-started").remove());
window.addEventListener("storage", (event) => {
  if (event.key === "daymark-demo-v1") location.reload();
});

render();
