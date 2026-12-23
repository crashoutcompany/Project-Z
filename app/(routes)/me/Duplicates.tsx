"use client";

import { useMemo, useState } from "react";
import { useCollection } from "@/lib/collection/use-collection";
import {
  DUPLICATE_THRESHOLD,
  duplicateCards,
} from "@/lib/collection/duplicates";
import { getRarityInfo, RARITY_CODES } from "@/lib/rarity";
import { RaritySymbol } from "@/components/CardBrowser/RarityFilter";
import type { SetWithCards } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Copy } from "lucide-react";

/**
 * Cards held more than 3 times, behind a toggle. The rarity chips narrow the
 * same list, so the two filters compose.
 */
export function Duplicates({ sets }: { sets: SetWithCards[] }) {
  const { collection } = useCollection();
  const [active, setActive] = useState(false);
  const [rarityFilter, setRarityFilter] = useState<string | null>(null);

  const cards = useMemo(
    () =>
      sets.flatMap((set) =>
        set.cards.map((card) => ({ ...card, setCode: set.code })),
      ),
    [sets],
  );
  const duplicates = useMemo(
    () => duplicateCards(collection, cards),
    [collection, cards],
  );
  const rarities = useMemo(() => {
    const present = new Set(duplicates.map((d) => d.card.rarity));
    return RARITY_CODES.filter((r) => present.has(r));
  }, [duplicates]);
  // A rarity chip can outlive its cards (copies sold or removed); treat a
  // filter with no matches as cleared rather than showing an empty list.
  const activeRarity =
    rarityFilter && rarities.includes(rarityFilter) ? rarityFilter : null;
  const visible = activeRarity
    ? duplicates.filter((d) => d.card.rarity === activeRarity)
    : duplicates;

  return (
    <section
      id="duplicates"
      data-testid="duplicates"
      className="bg-card ring-foreground/10 scroll-mt-20 rounded-2xl p-6 shadow-xs ring-1"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Duplicates</h2>
        <Button
          type="button"
          data-testid="duplicates-toggle"
          aria-pressed={active}
          variant={active ? "secondary" : "outline"}
          size="sm"
          onClick={() => setActive((on) => !on)}
          className="gap-1"
        >
          <Copy className="size-4" />
          {DUPLICATE_THRESHOLD + 1}+ copies
          <span data-testid="duplicates-count" className="tabular-nums">
            ({duplicates.length})
          </span>
        </Button>
      </div>

      {active ? (
        <div className="mt-3">
          {rarities.length > 1 ? (
            <div className="mb-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant={activeRarity === null ? "secondary" : "outline"}
                size="sm"
                onClick={() => setRarityFilter(null)}
              >
                All
              </Button>
              {rarities.map((rarity) => (
                <Button
                  key={rarity}
                  type="button"
                  data-testid="duplicates-rarity-filter"
                  variant={activeRarity === rarity ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => setRarityFilter(rarity)}
                  className="gap-1"
                >
                  <RaritySymbol rarity={rarity} className="[&_svg]:size-3" />
                  {getRarityInfo(rarity).name}
                </Button>
              ))}
            </div>
          ) : null}

          {visible.length === 0 ? (
            <p className="text-muted-foreground py-4 text-center text-sm">
              No cards with {DUPLICATE_THRESHOLD + 1} or more copies.
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
              {visible.map(({ card, count }) => (
                <li
                  key={card.id}
                  data-testid="duplicate-card"
                  data-card-id={card.id}
                  className="bg-muted/50 flex items-center gap-2 rounded-lg px-3 py-2 text-sm"
                >
                  <RaritySymbol
                    rarity={card.rarity}
                    className="shrink-0 [&_svg]:size-3"
                  />
                  <span className="min-w-0 flex-1 truncate" title={card.name}>
                    {card.name}{" "}
                    <span className="text-muted-foreground">
                      {card.setCode} #{card.number}
                    </span>
                  </span>
                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                    ×{count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="text-muted-foreground mt-2 text-sm">
          Show the cards you hold {DUPLICATE_THRESHOLD + 1} or more copies of.
        </p>
      )}
    </section>
  );
}
