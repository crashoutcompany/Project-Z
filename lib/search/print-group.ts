import { createHash } from "node:crypto";
import { printKey, type PrintKeyCard } from "./dedupe";

/** The card text `printKey` reads; enough to compute a print group key. */
export type PrintGroupSource = Pick<
  PrintKeyCard,
  "name" | "attacks" | "effects"
>;

/**
 * Stored as `Card.printGroupKey`: a SHA-256 of `printKey`, so every print of
 * one card (alt arts, reprints, promos) shares it. Hashing keeps the column
 * short; the grouping rule is `printKey`'s, unchanged.
 */
export function printGroupKey(card: PrintGroupSource): string {
  return createHash("sha256").update(printKey(card)).digest("hex");
}

/**
 * Maps each card ID to its print group: the lowest card ID among the cards
 * that share its `printGroupKey`.
 */
export function printGroupsByKey(
  cards: Array<{ id: number; printGroupKey: string }>,
): Map<number, number> {
  const lowestByKey = new Map<string, number>();
  for (const { id, printGroupKey: key } of cards) {
    const current = lowestByKey.get(key);
    if (current === undefined || id < current) lowestByKey.set(key, id);
  }
  return new Map(
    cards.map(({ id, printGroupKey: key }) => [id, lowestByKey.get(key)!]),
  );
}
