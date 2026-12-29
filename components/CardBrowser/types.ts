import type { ReactNode } from "react";
import { Card, Set } from "@/prisma/generated/client/client";
import type { TagMode } from "@/lib/search/filter-tags";

/** A card as the catalog loads it (`printGroupKey` is omitted by default). */
export type CardWithSet = Omit<Card, "printGroupKey"> & { set: Set };

export type SelectionMode = "want" | "give";

export type CardBrowserMode = "view" | "select" | "build";

export type SearchMode = "name" | "effects";

export type { TagMode };

export type SelectedCards = {
  want: CardWithSet[];
  give: CardWithSet[];
};

export type CardBrowserProps = {
  mode: CardBrowserMode;
  initialSetCode?: string;
  /** `{setCode}-{number}` deep-link, e.g. `A1-94`. Opens the detail sheet. */
  initialCardRef?: string;
  tradeableOnly?: boolean;
  defaultSearchMode?: SearchMode;
  showSearchModes?: boolean;
  onSelectionChange?: (selected: SelectedCards) => void;
  initialSelected?: SelectedCards;
  selected?: SelectedCards;
  onCardClick?: (card: CardWithSet) => void;
  cardCounts?: Record<number, number>;
  /** When set (Dex), tapping a card writes `?set=&card=` for sharing. */
  syncDexUrl?: boolean;
  /** Show collection badges on each card for adding/removing from collection. */
  showCollection?: boolean;
};

export type CardPage = { cards: CardWithSet[]; nextOffset: number | null };

export type CardGridProps = {
  initialCards: CardWithSet[];
  /** Where the next page starts (a card id or a result offset), or null. */
  initialCursor: number | null;
  /** Loads the page starting at `cursor` for the request on screen. */
  loadPage: (cursor: number) => Promise<CardPage>;
  /** Every matching card, for the load-more label. */
  total?: number;
  selectable: boolean;
  selectedCards: SelectedCards;
  cardCounts?: Record<number, number>;
  onCardClick?: (card: CardWithSet) => void;
  /** Show collection badges on each card for adding/removing from collection. */
  showCollection?: boolean;
};

export type CardItemProps = {
  card: CardWithSet;
  selectable: boolean;
  selectionState: "none" | "want" | "give";
  count?: number;
  priority?: boolean;
  onClick?: () => void;
  /** Show collection badge for adding/removing from collection. */
  showCollection?: boolean;
};

export type SetFilterProps = {
  sets: Pick<Set, "id" | "code" | "setName">[];
  /** Picked set ids; empty = every set. */
  selected: number[];
  onChange: (setIds: number[]) => void;
  disabled?: boolean;
  className?: string;
};

export type SearchBoxProps = {
  value: string;
  onChange: (value: string) => void;
  mode: SearchMode;
  onModeChange: (mode: SearchMode) => void;
  placeholder?: string;
  showModes?: boolean;
  /**
   * Shown below the input while it is focused; null for none. Clicking a
   * `[data-history-item]` inside closes it.
   */
  dropdown?: ReactNode;
};

export type TagFilterProps = {
  selected: string[];
  onChange: (tags: string[]) => void;
  mode: TagMode;
  onModeChange: (mode: TagMode) => void;
  disabled?: boolean;
};

export type TypeFilterProps = {
  selected: string[];
  onChange: (types: string[]) => void;
  disabled?: boolean;
  /** `bar`: a row of icons. `grid`: icons with names, for the filter sheet. */
  layout?: "bar" | "grid";
};

export type RarityFilterProps = {
  selected: string[];
  onChange: (rarities: string[]) => void;
  disabled?: boolean;
};

export type DuplicatesToggleProps = {
  pressed: boolean;
  onChange: (pressed: boolean) => void;
  disabled?: boolean;
};

export type ActiveFiltersProps = {
  /** Tags picked from the tag list. */
  picked: string[];
  /** Pokémon types picked from the type toggles. */
  types: string[];
  /** Rarity codes picked from the rarity toggles. */
  rarities: string[];
  /** Picked sets. */
  sets: { id: number; label: string }[];
  /** Tags parsed from the typed query (not also picked). */
  parsed: string[];
  /** Other parsed constraints, e.g. "Pokémon" or "HP≥100". */
  notes: string[];
  onRemovePicked: (tag: string) => void;
  onRemoveType: (type: string) => void;
  onRemoveRarity: (rarity: string) => void;
  onRemoveSet: (setId: number) => void;
  onRemoveParsed: (tag: string) => void;
  onClearAll: () => void;
  disabled?: boolean;
  /** Shown at the end of the row, outside the scrolling pills (Save search). */
  action?: ReactNode;
};
