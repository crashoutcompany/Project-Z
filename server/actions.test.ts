import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FetchCardsResult } from "./actions";
import { printKey, type PrintKeyCard } from "@/lib/search/dedupe";
import { printGroupKey } from "@/lib/search/print-group";

const {
  findMany,
  count,
  findUnique,
  findFirst,
  signOut,
  getSession,
  redirect,
  setFindMany,
  setCount,
  cardAggregate,
} = vi.hoisted(() => ({
  findMany: vi.fn(),
  count: vi.fn(async () => 0),
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  signOut: vi.fn(),
  getSession: vi.fn(),
  redirect: vi.fn(),
  setFindMany: vi.fn(),
  setCount: vi.fn(async () => 1),
  cardAggregate: vi.fn(async () => ({
    _max: { updatedAt: new Date("2026-01-01T00:00:00.000Z") },
  })),
}));

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

vi.mock("@/prisma/db", () => ({
  default: {
    card: { findMany, count, findUnique, findFirst, aggregate: cardAggregate },
    set: { findMany: setFindMany, count: setCount },
  },
}));

vi.mock("@/lib/auth", () => ({
  auth: { api: { signOut, getSession: vi.fn() } },
  getSession,
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("next/navigation", () => ({
  redirect,
}));

const { fetchCards, fetchCardDetail, fetchSetsWithCards, updateAuthStatus } =
  await import("./actions");

function expectOk(result: FetchCardsResult) {
  expect(result.status).toBe("ok");
  if (result.status !== "ok") throw new Error("expected ok");
  return result;
}

describe("fetchCards", () => {
  beforeEach(() => {
    findMany.mockReset();
    getSession.mockReset();
    getSession.mockResolvedValue({ user: { id: "u1" } });
  });

  it("returns signed_out without a session instead of throwing", async () => {
    getSession.mockResolvedValue(null);
    await expect(fetchCards({})).resolves.toEqual({ status: "signed_out" });
    expect(findMany).not.toHaveBeenCalled();
  });

  it("returns a next cursor when more than `limit` rows exist", async () => {
    const rows = Array.from({ length: 4 }, (_, i) => ({
      id: i + 1,
      name: `Card ${i + 1}`,
      set: { id: 1, code: "A1" },
    }));
    findMany.mockResolvedValue(rows);

    const result = await fetchCards({
      setIds: [1],
      limit: 3,
      search: "pika",
      showDuplicates: true,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 4,
        where: expect.objectContaining({
          setId: { in: [1] },
          name: { contains: "pika", mode: "insensitive" },
        }),
      }),
    );
    const page = expectOk(result);
    expect(page.cards).toHaveLength(3);
    expect(page.nextCursor).toBe(3);
  });

  it("trims the search and drops the name filter when it is blank", async () => {
    findMany.mockResolvedValue([]);
    await fetchCards({ search: "  pika  " });
    expect(findMany.mock.calls[0][0].where.name).toEqual({
      contains: "pika",
      mode: "insensitive",
    });

    await fetchCards({ search: "   " });
    expect(findMany.mock.calls[1][0].where).not.toHaveProperty("name");
  });

  it("applies tradeableOnly and skips the cursor row", async () => {
    findMany.mockResolvedValue([
      { id: 10, name: "Ten", set: { id: 2, code: "A2" } },
    ]);
    const result = await fetchCards({
      cursor: 9,
      tradeableOnly: true,
      limit: 20,
      showDuplicates: true,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 1,
        cursor: { id: 9 },
        where: expect.objectContaining({ isTradeable: true }),
      }),
    );
    const page = expectOk(result);
    expect(page.nextCursor).toBeNull();
    expect(page.cards).toHaveLength(1);
  });

  it("rejects page sizes above the cap instead of scanning the table", async () => {
    await expect(fetchCards({ limit: 1_000_000 })).rejects.toThrow();
    expect(findMany).not.toHaveBeenCalled();
  });

  it("rejects malformed params from the client", async () => {
    await expect(
      fetchCards({ setIds: "1" } as unknown as { setIds: number[] }),
    ).rejects.toThrow();
    expect(findMany).not.toHaveBeenCalled();
  });

  it("defaults the page size to 20", async () => {
    findMany.mockResolvedValue([]);
    await fetchCards({ showDuplicates: true });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 21 }),
    );
  });

  it("hides duplicates by default, keeping the lowest-rarity print", async () => {
    const print = (id: number, rarity: string) => ({
      id,
      name: "Pikachu ex",
      rarity,
      attacks: [
        {
          position: 0,
          name: "Circle Circuit",
          damageRaw: "30x",
          energyTypes: ["lightning"],
          effectText: "",
        },
      ],
      effects: [],
    });
    findMany
      .mockResolvedValueOnce([print(1, "UR"), print(2, "RR"), print(3, "SR")])
      .mockResolvedValueOnce([
        { ...print(2, "RR"), set: { id: 1, code: "A1" } },
      ]);

    const result = await fetchCards({
      search: "pikachu",
      rarities: ["RR", "UR", "SR"],
    });
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      name: { contains: "pikachu", mode: "insensitive" },
      rarity: { in: ["RR", "UR", "SR"] },
    });
    expect(findMany.mock.calls[1][0].where).toEqual({ id: { in: [2] } });
    const page = expectOk(result);
    expect(page.cards.map((c) => c.id)).toEqual([2]);
    expect(page.nextCursor).toBeNull();
  });

  it("rejects unknown rarities", async () => {
    await expect(fetchCards({ rarities: ["XYZ"] })).rejects.toThrow();
    expect(findMany).not.toHaveBeenCalled();
  });

  it("filters by type and reports the total on the first page", async () => {
    findMany.mockResolvedValue([]);
    count.mockResolvedValueOnce(42);
    const result = await fetchCards({
      types: ["grass", "fire"],
      setIds: [1, 2],
      showDuplicates: true,
    });
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      setId: { in: [1, 2] },
      OR: [
        { energyType: { in: ["grass", "fire"] } },
        { secondaryEnergyType: { in: ["grass", "fire"] } },
      ],
    });
    expect(expectOk(result).total).toBe(42);
  });

  it("rejects unknown types", async () => {
    await expect(fetchCards({ types: ["fairy"] })).rejects.toThrow();
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe("fetchCardDetail", () => {
  beforeEach(() => {
    getSession.mockReset();
    findUnique.mockReset();
    findFirst.mockReset();
  });

  it("tells signed-out callers to sign in without querying", async () => {
    getSession.mockResolvedValue(null);
    await expect(fetchCardDetail({ id: 1 })).resolves.toEqual({
      status: "signed_out",
    });
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("loads a card by id for a signed-in user", async () => {
    getSession.mockResolvedValue({ user: { id: "u1" } });
    findUnique.mockResolvedValue({
      id: 1,
      name: "Pikachu",
      imageUrl: "/pika.webp",
      number: 25,
      cardType: "POKEMON",
      rarity: "C",
      isTradeable: true,
      hp: 60,
      energyType: "lightning",
      stage: "BASIC",
      isEx: false,
      trainerType: null,
      weakness: "fighting",
      retreatCost: 1,
      set: { code: "A1", setName: "Genetic Apex" },
      attacks: [],
      effects: [],
    });

    const result = await fetchCardDetail({ id: 1 });
    expect(result).toMatchObject({
      status: "ok",
      detail: { name: "Pikachu", ref: "A1-25" },
    });
  });

  it("loads a card by ref for a signed-in user", async () => {
    getSession.mockResolvedValue({ user: { id: "u1" } });
    findFirst.mockResolvedValue({
      id: 2,
      name: "Mew",
      imageUrl: "/mew.webp",
      number: 151,
      cardType: "POKEMON",
      rarity: "AR",
      isTradeable: true,
      hp: 60,
      energyType: "psychic",
      stage: "BASIC",
      isEx: false,
      trainerType: null,
      weakness: "darkness",
      retreatCost: 1,
      set: { code: "A1a", setName: "Mythical Island" },
      attacks: [],
      effects: [],
    });

    const result = await fetchCardDetail({ ref: "A1a-151" });
    expect(result).toMatchObject({
      status: "ok",
      detail: { name: "Mew", ref: "A1a-151" },
    });
    expect(findFirst).toHaveBeenCalled();
  });

  it("reports not found without querying for malformed input", async () => {
    getSession.mockResolvedValue({ user: { id: "u1" } });
    const notFound = { status: "not_found" };
    await expect(fetchCardDetail({ ref: "A1-25'--" })).resolves.toEqual(
      notFound,
    );
    await expect(fetchCardDetail({ ref: "x".repeat(5000) })).resolves.toEqual(
      notFound,
    );
    await expect(fetchCardDetail({ ref: "   " })).resolves.toEqual(notFound);
    await expect(
      fetchCardDetail({ id: "1" } as unknown as { id: number }),
    ).resolves.toEqual(notFound);
    expect(findFirst).not.toHaveBeenCalled();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("reports not found when the card does not exist", async () => {
    getSession.mockResolvedValue({ user: { id: "u1" } });
    findUnique.mockResolvedValue(null);
    await expect(fetchCardDetail({ id: 999 })).resolves.toEqual({
      status: "not_found",
    });
  });

  it("reports not found when neither id nor ref is provided", async () => {
    getSession.mockResolvedValue({ user: { id: "u1" } });
    await expect(fetchCardDetail({})).resolves.toEqual({ status: "not_found" });
    expect(findUnique).not.toHaveBeenCalled();
    expect(findFirst).not.toHaveBeenCalled();
  });
});

describe("updateAuthStatus", () => {
  beforeEach(() => {
    signOut.mockReset();
    getSession.mockReset();
    redirect.mockReset();
  });

  it("signs out based on the server session", async () => {
    getSession.mockResolvedValue({ user: { id: "u1" } });
    await updateAuthStatus();
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(redirect).toHaveBeenCalledWith("/");
  });

  it("sends guests to sign-in without calling signOut", async () => {
    getSession.mockResolvedValue(null);
    await updateAuthStatus();
    expect(signOut).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith("/signin");
  });
});

describe("fetchSetsWithCards", () => {
  type FixtureCard = PrintKeyCard & { number: number; setId: number };
  const zap = {
    position: 0,
    name: "Zap",
    damageRaw: "20",
    energyTypes: ["lightning"],
    effectText: "",
  };
  const fixture = (
    id: number,
    setId: number,
    number: number,
    name: string,
    rarity: string,
    over: Partial<PrintKeyCard> = {},
  ): FixtureCard => ({
    id,
    setId,
    number,
    name,
    rarity,
    attacks: [zap],
    effects: [],
    ...over,
  });
  // Pikachu ex: a regular print (1), an alt art in another set (12), and a
  // promo (20). Pikachu with a different attack (2) is a separate card.
  const catalog: FixtureCard[] = [
    fixture(1, 1, 1, "Pikachu ex", "RR"),
    fixture(2, 1, 2, "Pikachu", "C", {
      attacks: [{ ...zap, damageRaw: "10" }],
    }),
    fixture(3, 1, 3, "Potion", "C", {
      attacks: [],
      effects: [{ kind: "TRAINER", effectText: "Heal 20 damage." }],
    }),
    fixture(12, 2, 1, "PIKACHU EX", "AR"),
    fixture(20, 2, 2, "Pikachu ex", "PROMO"),
  ];

  /** The grouping /me computed before keys were stored (commit 6bfdc213). */
  function legacyGroups(cards: PrintKeyCard[]): Record<number, number> {
    const lowest = new Map<string, number>();
    for (const c of cards) {
      const key = printKey(c);
      lowest.set(key, Math.min(lowest.get(key) ?? c.id, c.id));
    }
    return Object.fromEntries(
      cards.map((c) => [c.id, lowest.get(printKey(c))!]),
    );
  }

  function mockSets(stored: (card: FixtureCard) => string | null) {
    setFindMany.mockResolvedValue(
      [1, 2].map((setId) => ({
        id: setId,
        code: `S${setId}`,
        cards: catalog
          .filter((c) => c.setId === setId)
          .map((c) => ({
            id: c.id,
            rarity: c.rarity,
            name: c.name,
            number: c.number,
            printGroupKey: stored(c),
          })),
      })),
    );
    findMany.mockImplementation(
      async ({ where }: { where: { id: { in: number[] } } }) =>
        catalog
          .filter((c) => where.id.in.includes(c.id))
          .map(({ id, name, attacks, effects }) => ({
            id,
            name,
            attacks,
            effects,
          })),
    );
  }

  const groupsOf = (sets: Awaited<ReturnType<typeof fetchSetsWithCards>>) =>
    Object.fromEntries(
      sets.flatMap((s) => s.cards.map((c) => [c.id, c.printGroup])),
    );

  beforeEach(() => {
    findMany.mockReset();
    setFindMany.mockReset();
    getSession.mockReset();
    getSession.mockResolvedValue({ user: { id: "u1" } });
  });

  it("rejects without a session", async () => {
    getSession.mockResolvedValue(null);
    await expect(fetchSetsWithCards()).rejects.toThrow("Unauthorized");
    expect(setFindMany).not.toHaveBeenCalled();
  });

  it("reads stored keys without loading attacks or effects", async () => {
    mockSets((c) => printGroupKey(c));
    await fetchSetsWithCards();

    const select = setFindMany.mock.calls[0][0].include.cards.select;
    expect(select).toEqual({
      id: true,
      rarity: true,
      name: true,
      number: true,
      printGroupKey: true,
    });
    expect(select).not.toHaveProperty("attacks");
    expect(select).not.toHaveProperty("effects");
    // Every card is keyed, so the fallback query never runs.
    expect(findMany).not.toHaveBeenCalled();
  });

  it("groups alt arts the same as the previous attack/effect comparison", async () => {
    mockSets((c) => printGroupKey(c));
    const sets = await fetchSetsWithCards();
    expect(groupsOf(sets)).toEqual(legacyGroups(catalog));
    expect(groupsOf(sets)).toEqual({ 1: 1, 2: 2, 3: 3, 12: 1, 20: 1 });
    // The key stays on the server.
    expect(sets[0].cards[0]).not.toHaveProperty("printGroupKey");
  });

  it("computes keys for cards not yet backfilled, and only those", async () => {
    mockSets((c) => (c.id === 12 || c.id === 3 ? null : printGroupKey(c)));
    const sets = await fetchSetsWithCards();

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0].where).toEqual({ id: { in: [3, 12] } });
    expect(groupsOf(sets)).toEqual(legacyGroups(catalog));
  });
});
