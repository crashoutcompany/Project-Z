import { describe, expect, it } from "vitest";
import { printKey, type PrintKeyCard } from "./dedupe";
import { printGroupKey, printGroupsByKey } from "./print-group";

const attack = {
  position: 0,
  name: "Thunder Shock",
  damageRaw: "20",
  energyTypes: ["lightning"],
  effectText:
    "Flip a coin. If heads, your opponent's Active Pokémon is now Paralyzed.",
};

function card(over: Partial<PrintKeyCard> = {}) {
  return { name: "Pikachu", attacks: [attack], effects: [], ...over };
}

describe("printGroupKey", () => {
  it("is a SHA-256 hex digest", () => {
    expect(printGroupKey(card())).toMatch(/^[0-9a-f]{64}$/);
  });

  it("groups exactly the cards printKey groups", () => {
    const variants = [
      card(),
      card({ name: "  PIKACHU " }),
      card({
        attacks: [{ ...attack, effectText: attack.effectText.toUpperCase() }],
      }),
      card({ name: "Raichu" }),
      card({ attacks: [{ ...attack, damageRaw: "30" }] }),
      card({ effects: [{ kind: "ABILITY", effectText: "Heal 10." }] }),
    ];
    for (const a of variants) {
      for (const b of variants) {
        expect(printGroupKey(a) === printGroupKey(b)).toBe(
          printKey(a) === printKey(b),
        );
      }
    }
  });
});

describe("printGroupsByKey", () => {
  it("maps each card to the lowest ID sharing its key", () => {
    const groups = printGroupsByKey([
      { id: 7, printGroupKey: "a" },
      { id: 3, printGroupKey: "a" },
      { id: 5, printGroupKey: "b" },
      { id: 9, printGroupKey: "a" },
    ]);
    expect(Object.fromEntries(groups)).toEqual({ 7: 3, 3: 3, 5: 5, 9: 3 });
  });
});
