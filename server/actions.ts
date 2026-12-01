"use server";

import { auth, getSession } from "@/lib/auth";
import {
  getCardDetailById,
  getCardDetailByRef,
  isValidCardDetailRef,
  type CardDetail,
} from "@/lib/card-detail";
import { loadCatalogPage } from "@/lib/catalog-page";
import { RARITY_CODES } from "@/lib/rarity";
import {
  PRINT_KEY_ATTACK_SELECT,
  PRINT_KEY_EFFECT_SELECT,
  printKey,
} from "@/lib/search/dedupe";
import { ENERGY_TYPES } from "@/lib/search/tags";
import { Card, Set } from "@/prisma/generated/client/client";
import prisma from "@/prisma/db";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

/**
 * Signs the current user out, or sends a guest to the sign-in page.
 *
 * Reads the session on the server rather than trusting a client-supplied one.
 */
export const updateAuthStatus = async () => {
  const session = await getSession(await headers());
  if (session) {
    await auth.api.signOut({
      headers: await headers(),
    });
    redirect("/");
  } else {
    redirect("/signin");
  }
};

export type FetchCardsParams = {
  /** Sets to list; empty or missing = every set. */
  setIds?: number[];
  search?: string;
  cursor?: number;
  limit?: number;
  tradeableOnly?: boolean;
  rarities?: string[];
  types?: string[];
  showDuplicates?: boolean;
};

const FETCH_CARDS_MAX_LIMIT = 60;

const fetchCardsSchema = z.object({
  setIds: z.array(z.number().int().positive()).max(200).optional(),
  search: z.string().trim().max(100).optional(),
  cursor: z.number().int().positive().optional(),
  limit: z.number().int().min(1).max(FETCH_CARDS_MAX_LIMIT).default(20),
  tradeableOnly: z.boolean().default(false),
  rarities: z
    .array(z.enum(RARITY_CODES as [string, ...string[]]))
    .max(RARITY_CODES.length)
    .optional(),
  types: z.array(z.enum(ENERGY_TYPES)).max(ENERGY_TYPES.length).optional(),
  showDuplicates: z.boolean().default(false),
});

export type FetchCardsOk = {
  status: "ok";
  cards: Card[];
  nextCursor: number | null;
  /** Every matching card; only on the first page (no cursor). */
  total: number | null;
};

/**
 * `signed_out` is a result rather than a thrown error: production strips
 * server action error messages, and the catalog must not take the page down
 * to the error boundary when a session expires mid-browse.
 */
export type FetchCardsResult = FetchCardsOk | { status: "signed_out" };

/**
 * Fetches cards with cursor-based pagination, set, name, type and rarity
 * filters.
 * Prints of the same card collapse to one unless `showDuplicates` is set.
 *
 * @param {FetchCardsParams} params - The parameters for fetching cards.
 * @returns {Promise<FetchCardsResult>} The cards and next cursor for pagination.
 */
export const fetchCards = async (
  params: FetchCardsParams,
): Promise<FetchCardsResult> => {
  // Server actions are public POST endpoints, so require a session and never
  // trust the client's shape or page size.
  if (!(await getSession(await headers()))) return { status: "signed_out" };
  const page = await loadCatalogPage(fetchCardsSchema.parse(params));
  return { status: "ok", ...page };
};

export type FetchCardDetailInput = {
  id?: number;
  ref?: string;
};

/**
 * `signed_out` is a result rather than a thrown error: production strips
 * server action error messages, and the sheet needs to tell an expired
 * session apart from a failed request to offer sign-in.
 */
export type FetchCardDetailResult =
  | { status: "ok"; detail: CardDetail }
  | { status: "not_found" }
  | { status: "signed_out" };

const fetchCardDetailSchema = z.object({
  id: z.number().optional(),
  ref: z.string().max(5000).optional(),
});

/**
 * Loads attack, ability, and trainer text for the card detail sheet.
 * Catalog browsing stays on `fetchCards`; this is the on-demand inspect path.
 */
export const fetchCardDetail = async (
  input: FetchCardDetailInput,
): Promise<FetchCardDetailResult> => {
  const session = await getSession(await headers());
  if (!session) return { status: "signed_out" };

  const parsed = fetchCardDetailSchema.safeParse(input);
  if (!parsed.success) return { status: "not_found" };
  const { id, ref } = parsed.data;

  let detail: CardDetail | null = null;
  if (id !== undefined) {
    detail = await getCardDetailById(id);
  } else if (ref !== undefined) {
    const trimmed = ref.trim();
    // Malformed refs get the same "not found" result as a missing card.
    if (isValidCardDetailRef(trimmed)) {
      detail = await getCardDetailByRef(trimmed);
    }
  }
  return detail ? { status: "ok", detail } : { status: "not_found" };
};

export type SetWithCards = Set & {
  cards: Array<{
    id: number;
    rarity: string;
    name: string;
    number: number;
    /** Lowest card ID among every print of this card, across all sets. */
    printGroup: number;
  }>;
};

/**
 * Fetches all sets with their cards for the collection page.
 * Only includes id, rarity, name, number, and print group for each card
 * (enough for completion stats, where an owned alt art covers the card).
 */
export const fetchSetsWithCards = async (): Promise<SetWithCards[]> => {
  if (!(await getSession(await headers()))) throw new Error("Unauthorized");
  const sets = await prisma.set.findMany({
    orderBy: { id: "asc" },
    include: {
      cards: {
        select: {
          id: true,
          rarity: true,
          name: true,
          number: true,
          attacks: { select: PRINT_KEY_ATTACK_SELECT },
          effects: { select: PRINT_KEY_EFFECT_SELECT },
        },
        orderBy: { number: "asc" },
      },
    },
  });

  const groupByKey = new Map<string, number>();
  const keyById = new Map<number, string>();
  for (const set of sets) {
    for (const card of set.cards) {
      const key = printKey(card);
      keyById.set(card.id, key);
      const current = groupByKey.get(key);
      if (current === undefined || card.id < current) {
        groupByKey.set(key, card.id);
      }
    }
  }

  return sets.map((set) => ({
    ...set,
    cards: set.cards.map(({ id, rarity, name, number }) => ({
      id,
      rarity,
      name,
      number,
      printGroup: groupByKey.get(keyById.get(id)!)!,
    })),
  }));
};
