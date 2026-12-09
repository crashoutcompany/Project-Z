/**
 * The binder view of one set: a slot per card, in set-number order, with the
 * state the collection and want list put it in.
 */

import { type Collection, type CompletionCard, ownedCardIds } from "./index";
import type { WantList } from "./want-list";

/**
 * `covered` is a card that isn't owned itself but counts as owned through an
 * alt art, the same rule set completion uses.
 */
export type BinderSlotState = "owned" | "covered" | "wanted" | "missing";

export type BinderSlot<T> = { card: T; state: BinderSlotState };

/**
 * `otherPrints` are cards outside this set that share a print group with one in
 * it, so an alt art owned from another set still covers its slot.
 */
export function binderSlots<T extends CompletionCard & { number: number }>(
  cards: T[],
  otherPrints: CompletionCard[],
  collection: Collection,
  wantList: WantList,
): BinderSlot<T>[] {
  const ownedIds = ownedCardIds(collection, [...cards, ...otherPrints]);

  return cards
    .toSorted((a, b) => a.number - b.number)
    .map((card) => {
      let state: BinderSlotState = "missing";
      if (collection[card.id]) state = "owned";
      else if (ownedIds.has(card.id)) state = "covered";
      else if (wantList[card.id]) state = "wanted";
      return { card, state };
    });
}
