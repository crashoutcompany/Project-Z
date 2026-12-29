import { cacheLife, cacheTag } from "next/cache";
import { catalogCacheStamp } from "@/lib/catalog-cache";
import prisma from "@/prisma/db";
import type { CompletionCard } from "@/lib/collection";
import { pickPreviewCards, pickSpotlightSet } from "@/lib/set-spotlight";

export type SpotlightPreviewCard = {
  id: number;
  name: string;
  rarity: string;
  imageUrl: string;
};

export type SpotlightData = {
  code: string;
  setName: string;
  /** ISO timestamp. */
  releaseDate: string;
  /** The set's cards, enough for completion math. */
  cards: CompletionCard[];
  /** Prints in other sets that share a print group with one in this set. */
  otherPrints: CompletionCard[];
  preview: SpotlightPreviewCard[];
};

/**
 * The newest main expansion for the /dex banner, or `null` when there is none.
 * A pure catalog read, cached like the rest of the catalog.
 */
export async function loadSpotlight(): Promise<SpotlightData | null> {
  return cachedSpotlight(await catalogCacheStamp());
}

async function cachedSpotlight(stamp: string): Promise<SpotlightData | null> {
  "use cache";
  cacheTag("catalog");
  cacheLife("days");
  void stamp;

  const sets = await prisma.set.findMany({
    select: { id: true, code: true, setName: true, releaseDate: true },
  });
  const set = pickSpotlightSet(sets);
  if (!set?.releaseDate) return null;

  const cards = await prisma.card.findMany({
    where: { setId: set.id },
    select: {
      id: true,
      name: true,
      number: true,
      rarity: true,
      imageUrl: true,
      printGroupKey: true,
    },
    orderBy: { number: "asc" },
  });

  const keys = [
    ...new Set(
      cards.flatMap((c) => (c.printGroupKey ? [c.printGroupKey] : [])),
    ),
  ];
  const otherPrints =
    keys.length > 0
      ? await prisma.card.findMany({
          where: { printGroupKey: { in: keys }, setId: { not: set.id } },
          select: { id: true, rarity: true, printGroupKey: true },
        })
      : [];

  // Completion math wants numeric print groups; number the keys in order.
  const groupIds = new Map(keys.map((key, index) => [key, index + 1]));
  const toCompletion = (card: {
    id: number;
    rarity: string;
    printGroupKey: string | null;
  }): CompletionCard => ({
    id: card.id,
    rarity: card.rarity,
    ...(card.printGroupKey
      ? { printGroup: groupIds.get(card.printGroupKey) }
      : {}),
  });

  return {
    code: set.code,
    setName: set.setName,
    releaseDate: set.releaseDate.toISOString(),
    cards: cards.map(toCompletion),
    otherPrints: otherPrints.map(toCompletion),
    preview: pickPreviewCards(cards).map(({ id, name, rarity, imageUrl }) => ({
      id,
      name,
      rarity,
      imageUrl,
    })),
  };
}
