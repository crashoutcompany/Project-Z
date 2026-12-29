/**
 * The /dex new-set spotlight: which set it features, which cards it previews,
 * and the browser-only record of sets the user dismissed it for.
 */

import { rarityRank } from "@/lib/rarity";

/**
 * Pocket's main expansions are a series letter plus a number (A1, B2, C2).
 * Everything else is skipped: mini sets and deluxe packs add a letter suffix
 * (A1a, B4b), promo sets are `P-` codes (P-A), and special sets have a
 * multi-letter prefix (SP1).
 */
const MAIN_EXPANSION_CODE = /^[A-Z]\d+$/;

export function isMainExpansion(code: string): boolean {
  return MAIN_EXPANSION_CODE.test(code);
}

type DatedSet = { code: string; releaseDate: Date | string | null };

function releaseTime(set: DatedSet): number | null {
  if (set.releaseDate === null) return null;
  const time = new Date(set.releaseDate).getTime();
  return Number.isNaN(time) ? null : time;
}

/**
 * The newest main expansion by release date, or `null` when no main
 * expansion has one. Ties go to the higher set code (C2 over C1).
 */
export function pickSpotlightSet<T extends DatedSet>(sets: T[]): T | null {
  let best: { set: T; time: number } | null = null;
  for (const set of sets) {
    if (!isMainExpansion(set.code)) continue;
    const time = releaseTime(set);
    if (time === null) continue;
    if (
      !best ||
      time > best.time ||
      (time === best.time &&
        set.code.localeCompare(best.set.code, "en", { numeric: true }) > 0)
    ) {
      best = { set, time };
    }
  }
  return best?.set ?? null;
}

export type PreviewCandidate = {
  id: number;
  name: string;
  number: number;
  rarity: string;
  imageUrl: string | null;
};

/** Rarity codes the strip never shows: promos are reprints, not chase cards. */
const NON_PREVIEW_RARITIES = new Set(["PROMO"]);

/**
 * Up to `limit` of the set's rarest cards (Crown, then 3-Star, and so on down
 * the rarity order), one print per card name and only cards with an image. A
 * set with few high-rarity cards fills in from the next rarities down; one
 * without images yields fewer cards, or none.
 */
export function pickPreviewCards<T extends PreviewCandidate>(
  cards: T[],
  limit = 3,
): T[] {
  const seen = new Set<string>();
  const picked: T[] = [];
  const ranked = cards
    .filter(
      (card) =>
        !NON_PREVIEW_RARITIES.has(card.rarity) &&
        Boolean(card.imageUrl?.trim()),
    )
    .toSorted(
      (a, b) =>
        rarityRank(b.rarity) - rarityRank(a.rarity) || a.number - b.number,
    );
  for (const card of ranked) {
    if (picked.length >= limit) break;
    if (seen.has(card.name)) continue;
    seen.add(card.name);
    picked.push(card);
  }
  return picked;
}

/** e.g. "Dec 16, 2026". Release dates are calendar days, so read them in UTC. */
export function formatReleaseDate(releaseDate: Date | string): string {
  return new Date(releaseDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** The /dex URL filtered to one set, as the set links on /me build it. */
export function dexSetHref(code: string): string {
  return `/dex?set=${encodeURIComponent(code.toLowerCase())}`;
}

// --- Dismissal ---------------------------------------------------------------

export const SPOTLIGHT_DISMISS_PREFIX = "pz-dex-spotlight-dismissed:";

export function spotlightDismissKey(code: string): string {
  return `${SPOTLIGHT_DISMISS_PREFIX}${code}`;
}

/**
 * Dismissals made while storage refused the write (private browsing, quota),
 * so the banner still stays closed for the rest of the visit.
 */
const memoryDismissed = new Set<string>();

/** True when the user dismissed the spotlight for this set. Never throws. */
export function isSpotlightDismissed(code: string): boolean {
  if (memoryDismissed.has(code)) return true;
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(spotlightDismissKey(code)) !== null;
  } catch {
    return false;
  }
}

/** Records the dismissal for this set only; a newer set still shows. */
export function dismissSpotlight(code: string): void {
  memoryDismissed.add(code);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(spotlightDismissKey(code), "1");
  } catch {
    // Storage unavailable: the in-memory record covers this visit.
  }
}

/** Test hook: forget in-memory dismissals. */
export function resetSpotlightDismissMemory(): void {
  memoryDismissed.clear();
}
