import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dexSetHref,
  dismissSpotlight,
  formatReleaseDate,
  isMainExpansion,
  isSpotlightDismissed,
  pickPreviewCards,
  pickSpotlightSet,
  resetSpotlightDismissMemory,
  spotlightDismissKey,
} from "./set-spotlight";

describe("isMainExpansion", () => {
  it("accepts a series letter plus a number", () => {
    for (const code of ["A1", "A4", "B1", "B4", "C1", "C2", "D10"]) {
      expect(isMainExpansion(code)).toBe(true);
    }
  });

  it("skips promo, special, mini and deluxe sets", () => {
    for (const code of ["P-A", "P-B", "P-C", "SP1", "A1a", "B4b", "a1", ""]) {
      expect(isMainExpansion(code)).toBe(false);
    }
  });
});

describe("pickSpotlightSet", () => {
  const sets = [
    { code: "A1", releaseDate: new Date("2024-10-30") },
    { code: "C1", releaseDate: new Date("2026-10-29") },
    { code: "SP1", releaseDate: new Date("2026-10-31") },
    { code: "P-C", releaseDate: new Date("2026-10-29") },
    { code: "C2", releaseDate: new Date("2026-12-16") },
    // Newer than C2 but not main expansions.
    { code: "C2a", releaseDate: new Date("2027-01-28") },
    { code: "P-D", releaseDate: new Date("2027-02-01") },
    { code: "SP2", releaseDate: new Date("2027-02-02") },
  ];

  it("picks the newest main expansion, skipping promo and special sets", () => {
    expect(pickSpotlightSet(sets)?.code).toBe("C2");
  });

  it("moves on to a newer main expansion when one ships", () => {
    const next = [...sets, { code: "C3", releaseDate: "2027-03-01" }];
    expect(pickSpotlightSet(next)?.code).toBe("C3");
  });

  it("ignores main expansions without a release date", () => {
    expect(
      pickSpotlightSet([...sets, { code: "C9", releaseDate: null }])?.code,
    ).toBe("C2");
  });

  it("breaks release-date ties by set code", () => {
    const tie = [
      { code: "C10", releaseDate: "2027-01-01" },
      { code: "C9", releaseDate: "2027-01-01" },
    ];
    expect(pickSpotlightSet(tie)?.code).toBe("C10");
  });

  it("returns null when nothing qualifies", () => {
    expect(pickSpotlightSet([])).toBeNull();
    expect(
      pickSpotlightSet([{ code: "P-A", releaseDate: "2024-10-30" }]),
    ).toBeNull();
  });
});

describe("pickPreviewCards", () => {
  const card = (
    id: number,
    name: string,
    rarity: string,
    imageUrl: string | null = `https://img/${id}.webp`,
  ) => ({ id, name, number: id, rarity, imageUrl });

  it("takes the rarest cards first: Crown, 3-Star, then 2-Star", () => {
    const picked = pickPreviewCards([
      card(1, "Bulbasaur", "C"),
      card(2, "Lugia ex", "SR"),
      card(3, "Mew ex", "UR"),
      card(4, "Ho-Oh ex", "IM"),
      card(5, "Pikachu", "AR"),
    ]);
    expect(picked.map((c) => c.id)).toEqual([3, 4, 2]);
  });

  it("shows one print per card name", () => {
    const picked = pickPreviewCards([
      card(1, "Mew ex", "UR"),
      card(2, "Mew ex", "IM"),
      card(3, "Lugia ex", "SR"),
    ]);
    expect(picked.map((c) => c.id)).toEqual([1, 3]);
  });

  it("fills in from lower rarities when a set has few chase cards", () => {
    const picked = pickPreviewCards([
      card(1, "Bulbasaur", "C"),
      card(2, "Ivysaur", "U"),
      card(3, "Venusaur ex", "RR"),
    ]);
    expect(picked.map((c) => c.id)).toEqual([3, 2, 1]);
  });

  it("skips promos and cards without images", () => {
    const picked = pickPreviewCards([
      card(1, "Mew ex", "UR", ""),
      card(2, "Lugia ex", "IM", null),
      card(3, "Pikachu", "PROMO"),
      card(4, "Ho-Oh ex", "SR"),
    ]);
    expect(picked.map((c) => c.id)).toEqual([4]);
    expect(pickPreviewCards([card(1, "Mew ex", "UR", "  ")])).toEqual([]);
  });

  it("respects the limit", () => {
    const cards = Array.from({ length: 6 }, (_, i) =>
      card(i + 1, `Card ${i}`, "SR"),
    );
    expect(pickPreviewCards(cards, 2)).toHaveLength(2);
  });
});

describe("formatReleaseDate / dexSetHref", () => {
  it("formats release dates as calendar days", () => {
    expect(formatReleaseDate("2026-12-16T00:00:00.000Z")).toBe("Dec 16, 2026");
  });

  it("links to /dex filtered by the set, as /me does", () => {
    expect(dexSetHref("C2")).toBe("/dex?set=c2");
  });
});

describe("spotlight dismissal", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    resetSpotlightDismissMemory();
    store = new Map();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persists a dismissal keyed by set code", () => {
    expect(isSpotlightDismissed("C2")).toBe(false);
    dismissSpotlight("C2");
    expect(store.get(spotlightDismissKey("C2"))).toBe("1");
    // A fresh page load (no in-memory record) still reads it.
    resetSpotlightDismissMemory();
    expect(isSpotlightDismissed("C2")).toBe(true);
  });

  it("shows the banner again for a newer set", () => {
    dismissSpotlight("C2");
    expect(isSpotlightDismissed("C3")).toBe(false);
  });

  it("survives storage that throws (private browsing)", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("SecurityError");
        },
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      },
    });
    expect(isSpotlightDismissed("C2")).toBe(false);
    expect(() => dismissSpotlight("C2")).not.toThrow();
    // Stays dismissed for the rest of the visit.
    expect(isSpotlightDismissed("C2")).toBe(true);
  });

  it("reads as not dismissed on the server", () => {
    vi.unstubAllGlobals();
    expect(isSpotlightDismissed("C2")).toBe(false);
  });
});
