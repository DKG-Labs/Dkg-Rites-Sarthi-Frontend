/*
 * Counts rail-mill save requests (POST / PUT / DELETE through apiCall) that are still running,
 * so submit buttons can show a spinner and block a second click until the save finishes.
 */
import { useSyncExternalStore } from "react";

let pending = 0;
const listeners = new Set();

// While a save runs, <body> gets "dkg-saving": CSS locks every open modal (Cancel, ×, mask click),
// and Esc cannot close it – so a popup is never closed half-way through its own save.
const lockModals = () => {
  if (typeof document === "undefined") return;
  document.body.classList.toggle("dkg-saving", pending > 0);
};
if (typeof document !== "undefined") {
  document.addEventListener(
    "keydown",
    (e) => {
      if (pending > 0 && e.key === "Escape") e.stopPropagation();
    },
    true
  );
}

const notify = () => {
  lockModals();
  listeners.forEach((l) => l());
};

export const saveStarted = () => {
  pending += 1;
  notify();
};

export const saveFinished = () => {
  pending = Math.max(0, pending - 1);
  notify();
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** true while any save request is running */
export const useSaving = () => useSyncExternalStore(subscribe, () => pending > 0);
