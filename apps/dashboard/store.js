import { seedState } from "./domain.js";

export const STORAGE_KEY = "daymark-demo-v1";

export function loadState(storage = localStorage) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.slots) && Array.isArray(saved.bookings)) return saved;
  } catch {
    // A malformed local demo record is replaced with a fresh sample workspace.
  }
  return seedState();
}

export function saveState(state, storage = localStorage) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}
