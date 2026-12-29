import prisma from "@/prisma/db";
import { fetchSetsWithCards, type SetWithCards } from "@/server/actions";

export type BinderCard = SetWithCards["cards"][number] & { imageUrl: string };

export type Binder = {
  code: string;
  setName: string;
  cards: BinderCard[];
  /** Prints of this set's cards from other sets, for alt-art ownership. */
  otherPrints: Array<{ id: number; rarity: string; printGroup: number }>;
};

/**
 * One set for the binder page, built on the set-completion data. Matches the
 * set code case-insensitively; `null` when there is no such set. Requires a
 * session (`fetchSetsWithCards` rejects without one).
 */
export async function fetchBinder(code: string): Promise<Binder | null> {
  const sets = await fetchSetsWithCards();
  const wanted = code.toLowerCase();
  const set = sets.find((s) => s.code.toLowerCase() === wanted);
  if (!set) return null;

  const images = await prisma.card.findMany({
    where: { setId: set.id },
    select: { id: true, imageUrl: true },
  });
  const imageById = new Map(images.map((c) => [c.id, c.imageUrl]));
  const groups = new Set(set.cards.map((card) => card.printGroup));

  return {
    code: set.code,
    setName: set.setName,
    cards: set.cards.map((card) => ({
      ...card,
      imageUrl: imageById.get(card.id) ?? "/back.png",
    })),
    otherPrints: sets
      .filter((other) => other.id !== set.id)
      .flatMap((other) => other.cards)
      .filter((card) => groups.has(card.printGroup))
      .map(({ id, rarity, printGroup }) => ({ id, rarity, printGroup })),
  };
}
