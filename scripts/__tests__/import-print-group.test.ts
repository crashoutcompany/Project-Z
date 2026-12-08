import { beforeEach, describe, expect, it, vi } from "vitest";
import { SET_MAP } from "../lib/set-map";
import { printGroupKey } from "../../lib/search/print-group";

type Upsert = {
  create: Record<string, unknown> & { name: string; printGroupKey: string };
  update: Record<string, unknown> & { printGroupKey: string };
};
type Written = {
  upsert: Upsert;
  attacks: Array<{
    position: number;
    name: string;
    damageRaw: string;
    energyTypes: string[];
    effectText: string;
  }>;
  effects: Array<{ kind: string; effectText: string }>;
};

const { written, prismaMock } = vi.hoisted(() => {
  const written = new Map<number, Written>();
  let nextId = 1;
  const tx = {
    card: {
      upsert: async (args: Upsert) => {
        const id = nextId++;
        written.set(id, { upsert: args, attacks: [], effects: [] });
        return { id };
      },
    },
    attack: {
      deleteMany: async () => ({ count: 0 }),
      createMany: async ({ data }: { data: Array<{ cardId: number }> }) => {
        written.get(data[0].cardId)!.attacks.push(...(data as never[]));
        return { count: data.length };
      },
    },
    cardEffect: {
      deleteMany: async () => ({ count: 0 }),
      createMany: async ({ data }: { data: Array<{ cardId: number }> }) => {
        written.get(data[0].cardId)!.effects.push(...(data as never[]));
        return { count: data.length };
      },
    },
  };
  const prismaMock = {
    set: { findMany: vi.fn(), create: vi.fn() },
    card: { findMany: vi.fn(async () => []) },
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
  };
  return { written, prismaMock };
});

vi.mock("../../prisma/db", () => ({ default: prismaMock }));

const { runImport } = await import("../import-cards");

describe("runImport print groups", () => {
  beforeEach(() => {
    written.clear();
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.spyOn(console, "log").mockImplementation(() => {});
    prismaMock.set.findMany.mockResolvedValue(
      Object.values(SET_MAP).map((info, i) => ({ id: i + 1, code: info.code })),
    );
  });

  it("stores the print group key computed from the written card text", async () => {
    await runImport({ skipUpload: true, perSetLimit: 20 });
    expect(written.size).toBeGreaterThan(0);

    const groups = new Map<string, Set<string>>();
    const sizes = new Map<string, number>();
    for (const { upsert, attacks, effects } of written.values()) {
      const expected = printGroupKey({
        name: upsert.create.name,
        attacks,
        effects,
      });
      // Same key on create and update, and it is the one the backfill and the
      // /me fallback would compute from the stored rows.
      expect(upsert.create.printGroupKey).toBe(expected);
      expect(upsert.update.printGroupKey).toBe(expected);
      const names = groups.get(expected) ?? new Set();
      names.add(upsert.create.name);
      groups.set(expected, names);
      sizes.set(expected, (sizes.get(expected) ?? 0) + 1);
    }
    // The sample holds alt arts / reprints, and they share a key.
    expect(Math.max(...sizes.values())).toBeGreaterThan(1);
    // Every group holds one card name; different cards never share a key.
    for (const names of groups.values()) expect(names.size).toBe(1);
  });
});
