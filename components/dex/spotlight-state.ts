"use client";

import type { MouseEvent } from "react";
import { useSyncExternalStore } from "react";
import {
  type Collection,
  type CompletionCard,
  computeCompletion,
  ownedCardIds,
} from "@/lib/collection";
import {
  dismissSpotlight,
  isSpotlightDismissed,
  SPOTLIGHT_DISMISS_PREFIX,
} from "@/lib/set-spotlight";

// --- Dismissal store ----------------------------------------------------------

const listeners = new Set<() => void>();

function notifyDismissChange(): void {
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  if (event.key === null || event.key.startsWith(SPOTLIGHT_DISMISS_PREFIX)) {
    notifyDismissChange();
  }
}

function subscribeDismiss(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

/**
 * The server cannot read localStorage, so it renders the banner hidden and the
 * client shows it after hydration unless this set was dismissed. That way a
 * dismissed banner never flashes back in on load.
 */
export function useSpotlightDismissed(code: string): boolean {
  return useSyncExternalStore(
    subscribeDismiss,
    () => isSpotlightDismissed(code),
    () => true,
  );
}

/**
 * The dismiss button's click: records the dismissal and keeps the click from
 * reaching the banner's set link.
 */
export function handleDismissClick(
  event: Pick<MouseEvent, "preventDefault" | "stopPropagation">,
  code: string,
): void {
  event.preventDefault();
  event.stopPropagation();
  dismissSpotlight(code);
  notifyDismissChange();
}

/**
 * Cards of the set the collection covers, by the same rule as set completion
 * on /me: an alt art owned from another set fills its slot too.
 */
export function spotlightOwnedCount(
  collection: Collection,
  cards: CompletionCard[],
  otherPrints: CompletionCard[],
): number {
  const ownedIds = ownedCardIds(collection, [...cards, ...otherPrints]);
  return computeCompletion(collection, cards, ownedIds).owned;
}

/** "12 / 236 collected" signed in, "236 cards" signed out. */
export function spotlightProgressText(
  owned: number | null,
  total: number,
): string {
  if (owned === null) return `${total} ${total === 1 ? "card" : "cards"}`;
  return `${owned} / ${total} collected`;
}
