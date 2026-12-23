/**
 * Copy-count math for the collection page: how many copies are owned in
 * total, and which cards pile up past the number a player can use.
 */

import type { Collection } from "./index";

/** A card is a duplicate once the collection holds more copies than this. */
export const DUPLICATE_THRESHOLD = 3;

/** True when a card's copy count is greater than 3 (4 or more copies). */
export function isDuplicateCount(count: number): boolean {
  return count > DUPLICATE_THRESHOLD;
}

export type CopyTotals = {
  /** Sum of every owned card's copy count. */
  copies: number;
  /** Cards with at least one copy. */
  unique: number;
};

/**
 * Totals the copies held for the given cards. Only cards in `cards` count, so
 * stale IDs left in storage don't inflate the numbers.
 */
export function copyTotals(
  collection: Collection,
  cards: { id: number }[],
): CopyTotals {
  let copies = 0;
  let unique = 0;
  for (const card of cards) {
    const count = collection[card.id] ?? 0;
    if (count > 0) {
      copies += count;
      unique++;
    }
  }
  return { copies, unique };
}

/**
 * The cards held more than 3 times, each with its copy count, in the order
 * given. The caller's own filters (rarity, set) run over `cards` first or over
 * this result, so the duplicates filter composes with them.
 */
export function duplicateCards<T extends { id: number }>(
  collection: Collection,
  cards: T[],
): { card: T; count: number }[] {
  const result: { card: T; count: number }[] = [];
  for (const card of cards) {
    const count = collection[card.id] ?? 0;
    if (isDuplicateCount(count)) result.push({ card, count });
  }
  return result;
}
