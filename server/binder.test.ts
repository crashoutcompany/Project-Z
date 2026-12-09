import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchSetsWithCards, findMany } = vi.hoisted(() => ({
  fetchSetsWithCards: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("@/server/actions", () => ({ fetchSetsWithCards }));
vi.mock("@/prisma/db", () => ({ default: { card: { findMany } } }));

const { fetchBinder } = await import("./binder");

const card = (id: number, number: number, printGroup = id) => ({
  id,
  number,
  printGroup,
  name: `Card ${id}`,
  rarity: "C",
});

describe("fetchBinder", () => {
  beforeEach(() => {
    findMany.mockReset();
    findMany.mockResolvedValue([{ id: 1, imageUrl: "one.png" }]);
    fetchSetsWithCards.mockReset();
    fetchSetsWithCards.mockResolvedValue([
      {
        id: 10,
        code: "A1a",
        setName: "Mythical Island",
        cards: [card(1, 1), card(2, 2)],
      },
      {
        id: 11,
        code: "A2",
        setName: "Space-Time Smackdown",
        cards: [card(3, 1, 1), card(4, 2)],
      },
    ]);
  });

  it("returns the set's cards with art, whatever the code's case", async () => {
    const binder = await fetchBinder("a1A");

    expect(binder).toMatchObject({ code: "A1a", setName: "Mythical Island" });
    expect(binder?.cards.map((c) => [c.id, c.imageUrl])).toEqual([
      [1, "one.png"],
      [2, "/back.png"],
    ]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { setId: 10 } }),
    );
  });

  it("includes only other sets' prints of this set's cards", async () => {
    const binder = await fetchBinder("a1a");

    expect(binder?.otherPrints).toEqual([
      { id: 3, rarity: "C", printGroup: 1 },
    ]);
  });

  it("returns null for an unknown set without querying art", async () => {
    expect(await fetchBinder("zz")).toBeNull();
    expect(findMany).not.toHaveBeenCalled();
  });

  it("rejects when the set data does", async () => {
    fetchSetsWithCards.mockRejectedValue(new Error("Unauthorized"));

    await expect(fetchBinder("a1a")).rejects.toThrow("Unauthorized");
    expect(findMany).not.toHaveBeenCalled();
  });
});
