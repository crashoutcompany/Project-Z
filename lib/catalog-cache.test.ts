import { beforeEach, describe, expect, it, vi } from "vitest";

const setCount = vi.fn();
const cardAggregate = vi.fn();

vi.mock("@/prisma/db", () => ({
  default: {
    set: { count: setCount },
    card: { aggregate: cardAggregate },
  },
}));

const { catalogCacheStamp } = await import("./catalog-cache");

describe("catalogCacheStamp", () => {
  beforeEach(() => {
    setCount.mockReset();
    cardAggregate.mockReset();
  });

  it("is none when the catalog is empty", async () => {
    setCount.mockResolvedValue(0);
    cardAggregate.mockResolvedValue({ _max: { updatedAt: null } });
    await expect(catalogCacheStamp()).resolves.toBe("0:none");
  });

  it("changes when a set is added or a card is written", async () => {
    const before = new Date("2026-12-01T00:00:00.000Z");
    const after = new Date("2026-12-16T12:00:00.000Z");
    setCount.mockResolvedValueOnce(3);
    cardAggregate.mockResolvedValueOnce({ _max: { updatedAt: before } });
    const first = await catalogCacheStamp();

    setCount.mockResolvedValueOnce(4);
    cardAggregate.mockResolvedValueOnce({ _max: { updatedAt: after } });
    const second = await catalogCacheStamp();

    expect(first).toBe("3:2026-12-01T00:00:00.000Z");
    expect(second).toBe("4:2026-12-16T12:00:00.000Z");
    expect(second).not.toBe(first);
    expect(cardAggregate).toHaveBeenCalledWith({ _max: { updatedAt: true } });
  });
});
