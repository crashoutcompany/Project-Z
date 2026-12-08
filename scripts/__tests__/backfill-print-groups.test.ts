import { describe, expect, it } from "vitest";
import {
  chunkUpdates,
  planPrintGroupBackfill,
  type BackfillRow,
} from "../backfill-print-groups";
import { printGroupKey } from "../../lib/search/print-group";

const attack = {
  position: 0,
  name: "Gnaw",
  damageRaw: "20",
  energyTypes: ["colorless"],
  effectText: "",
};

function row(id: number, printGroupKeyValue: string | null): BackfillRow {
  return {
    id,
    name: "Rattata",
    attacks: [attack],
    effects: [],
    printGroupKey: printGroupKeyValue,
  };
}

describe("planPrintGroupBackfill", () => {
  const key = printGroupKey(row(0, null));

  it("fills missing and stale keys and skips correct ones", () => {
    expect(
      planPrintGroupBackfill([row(1, null), row(2, "stale"), row(3, key)]),
    ).toEqual([
      { id: 1, printGroupKey: key },
      { id: 2, printGroupKey: key },
    ]);
  });

  it("is idempotent: applying the plan leaves nothing to do", () => {
    const rows = [row(1, null), row(2, "stale"), row(3, key)];
    const applied = new Map(
      planPrintGroupBackfill(rows).map((u) => [u.id, u.printGroupKey]),
    );
    const after = rows.map((r) => ({
      ...r,
      printGroupKey: applied.get(r.id) ?? r.printGroupKey,
    }));
    expect(planPrintGroupBackfill(after)).toEqual([]);
  });
});

describe("chunkUpdates", () => {
  it("splits updates into batches of at most `size`", () => {
    const updates = Array.from({ length: 5 }, (_, i) => ({
      id: i,
      printGroupKey: "k",
    }));
    expect(chunkUpdates(updates, 2).map((c) => c.length)).toEqual([2, 2, 1]);
  });
});
