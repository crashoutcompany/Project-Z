import { beforeEach, describe, expect, it, vi } from "vitest";

const setFindMany = vi.fn();
const cardFindMany = vi.fn();
const setCount = vi.fn(async () => 4);
const cardAggregate = vi.fn(async () => ({
  _max: { updatedAt: new Date("2026-12-16T00:00:00.000Z") },
}));

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/prisma/db", () => ({
  default: {
    set: { findMany: setFindMany, count: setCount },
    card: { findMany: cardFindMany, aggregate: cardAggregate },
  },
}));

const { loadSpotlight } = await import("./load-spotlight");

const sets = [
  {
    id: 1,
    code: "C1",
    setName: "Dual Fusion",
    releaseDate: new Date("2026-10-29"),
  },
  {
    id: 2,
    code: "SP1",
    setName: "First Partners",
    releaseDate: new Date("2026-10-31"),
  },
  {
    id: 3,
    code: "C2",
    setName: "Legend of the Silver Ocean",
    releaseDate: new Date("2026-12-16"),
  },
  {
    id: 4,
    code: "P-C",
    setName: "Promo-C",
    releaseDate: new Date("2027-01-01"),
  },
];

const c2Cards = [
  {
    id: 30,
    name: "Bulbasaur",
    number: 1,
    rarity: "C",
    imageUrl: "https://img/30.webp",
    printGroupKey: null,
  },
  {
    id: 31,
    name: "Lugia ex",
    number: 2,
    rarity: "RR",
    imageUrl: "https://img/31.webp",
    printGroupKey: "lugia",
  },
  {
    id: 32,
    name: "Lugia ex",
    number: 3,
    rarity: "UR",
    imageUrl: "https://img/32.webp",
    printGroupKey: "lugia",
  },
];

describe("loadSpotlight", () => {
  beforeEach(() => {
    setFindMany.mockReset().mockResolvedValue(sets);
    cardFindMany.mockReset();
  });

  it("features the newest main expansion with its cards and preview", async () => {
    cardFindMany
      .mockResolvedValueOnce(c2Cards)
      .mockResolvedValueOnce([
        { id: 99, rarity: "SR", printGroupKey: "lugia" },
      ]);

    const data = await loadSpotlight();

    expect(cardFindMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ where: { setId: 3 } }),
    );
    expect(cardFindMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { printGroupKey: { in: ["lugia"] }, setId: { not: 3 } },
      }),
    );
    expect(data).toMatchObject({
      code: "C2",
      setName: "Legend of the Silver Ocean",
      releaseDate: "2026-12-16T00:00:00.000Z",
    });
    expect(data?.cards).toEqual([
      { id: 30, rarity: "C" },
      { id: 31, rarity: "RR", printGroup: 1 },
      { id: 32, rarity: "UR", printGroup: 1 },
    ]);
    expect(data?.otherPrints).toEqual([
      { id: 99, rarity: "SR", printGroup: 1 },
    ]);
    expect(data?.preview.map((c) => c.id)).toEqual([32, 30]);
  });

  it("skips the print lookup when no card has a print group", async () => {
    cardFindMany.mockResolvedValueOnce([c2Cards[0]]);
    const data = await loadSpotlight();
    expect(cardFindMany).toHaveBeenCalledTimes(1);
    expect(data?.otherPrints).toEqual([]);
  });

  it("returns null when there is no main expansion", async () => {
    setFindMany.mockResolvedValue([sets[1], sets[3]]);
    await expect(loadSpotlight()).resolves.toBeNull();
    expect(cardFindMany).not.toHaveBeenCalled();
  });
});
