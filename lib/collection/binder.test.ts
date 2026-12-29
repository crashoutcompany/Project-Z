import { describe, expect, it } from "vitest";
import { binderSlots } from "./binder";

const card = (id: number, number: number, rarity = "C", printGroup = id) => ({
  id,
  number,
  rarity,
  printGroup,
});

const states = (slots: ReturnType<typeof binderSlots>) =>
  slots.map((slot) => [slot.card.id, slot.state]);

describe("binderSlots", () => {
  it("gives every card a slot in set-number order", () => {
    const slots = binderSlots(
      [card(3, 10), card(1, 2), card(2, 1)],
      [],
      {},
      {},
    );

    expect(states(slots)).toEqual([
      [2, "missing"],
      [1, "missing"],
      [3, "missing"],
    ]);
  });

  it("marks owned and wanted cards", () => {
    const slots = binderSlots(
      [card(1, 1), card(2, 2), card(3, 3)],
      [],
      { 1: 2 },
      { 2: 1 },
    );

    expect(states(slots)).toEqual([
      [1, "owned"],
      [2, "wanted"],
      [3, "missing"],
    ]);
  });

  it("shows an owned card as owned even when more copies are wanted", () => {
    const slots = binderSlots([card(1, 1)], [], { 1: 1 }, { 1: 1 });

    expect(states(slots)).toEqual([[1, "owned"]]);
  });

  it("keeps a separate slot for an alt art of an owned card", () => {
    const regular = card(1, 1, "RR", 1);
    const altArt = card(2, 2, "SR", 1);

    expect(states(binderSlots([regular, altArt], [], { 1: 1 }, {}))).toEqual([
      [1, "owned"],
      [2, "missing"],
    ]);
  });

  it("covers a card through an alt art, even one from another set", () => {
    const regular = card(1, 1, "RR", 1);
    const altArtElsewhere = card(9, 40, "SR", 1);

    const slots = binderSlots([regular], [altArtElsewhere], { 9: 1 }, { 1: 1 });

    expect(states(slots)).toEqual([[1, "covered"]]);
  });
});
