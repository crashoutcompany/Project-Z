import { describe, it, expect } from "vitest";
import {
  DUPLICATE_THRESHOLD,
  copyTotals,
  duplicateCards,
  isDuplicateCount,
} from "./duplicates";

const cards = [1, 2, 3, 4, 5].map((id) => ({ id, rarity: id < 4 ? "C" : "R" }));

describe("copyTotals", () => {
  it("is zero for an empty collection", () => {
    expect(copyTotals({}, cards)).toEqual({ copies: 0, unique: 0 });
  });

  it("sums per-card counts and counts unique cards separately", () => {
    expect(copyTotals({ 1: 2, 2: 1, 3: 5 }, cards)).toEqual({
      copies: 8,
      unique: 3,
    });
  });

  it("ignores IDs that are not in the catalog", () => {
    expect(copyTotals({ 1: 2, 999: 7 }, cards)).toEqual({
      copies: 2,
      unique: 1,
    });
  });

  it("does not count zero quantities as unique", () => {
    expect(copyTotals({ 1: 0, 2: 3 }, cards)).toEqual({ copies: 3, unique: 1 });
  });
});

describe("isDuplicateCount", () => {
  it("excludes 3 copies and includes 4", () => {
    expect(DUPLICATE_THRESHOLD).toBe(3);
    expect(isDuplicateCount(3)).toBe(false);
    expect(isDuplicateCount(4)).toBe(true);
    expect(isDuplicateCount(0)).toBe(false);
  });
});

describe("duplicateCards", () => {
  it("excludes count === 3 and includes count >= 4", () => {
    const result = duplicateCards({ 1: 2, 2: 3, 3: 4, 4: 9 }, cards);
    expect(result.map((r) => r.card.id)).toEqual([3, 4]);
    expect(result.map((r) => r.count)).toEqual([4, 9]);
  });

  it("skips cards that are not owned", () => {
    expect(duplicateCards({ 99: 8 }, cards)).toEqual([]);
  });

  it("composes with a rarity filter applied before or after", () => {
    const collection = { 1: 4, 4: 4, 5: 3 };
    const before = duplicateCards(
      collection,
      cards.filter((c) => c.rarity === "R"),
    );
    const after = duplicateCards(collection, cards).filter(
      (r) => r.card.rarity === "R",
    );
    expect(before.map((r) => r.card.id)).toEqual([4]);
    expect(after).toEqual(before);
  });
});
