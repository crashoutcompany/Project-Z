"use client";

import { memo, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, Bookmark, Check } from "lucide-react";
import LazyImage from "@/components/LazyImage";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { binderSlots, type BinderSlotState } from "@/lib/collection/binder";
import { useCollection } from "@/lib/collection/use-collection";
import { useWantList } from "@/lib/collection/use-want-list";
import { cn } from "@/lib/utils";
import type { Binder, BinderCard } from "@/server/binder";

const subscribeNever = () => () => {};

/** False on the server and during hydration, true afterwards. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

export function BinderGrid({ binder }: { binder: Binder }) {
  const { collection } = useCollection();
  const { wantList, toggle } = useWantList();
  // The collection and want list live in this browser, so until hydration the
  // slots have no state: nothing reads as missing and nothing can be tapped.
  const hydrated = useHydrated();

  const slots = useMemo(
    () => binderSlots(binder.cards, binder.otherPrints, collection, wantList),
    [binder, collection, wantList],
  );

  const total = slots.length;
  const owned = slots.filter(
    (slot) => slot.state === "owned" || slot.state === "covered",
  ).length;
  const wanted = slots.filter((slot) => slot.state === "wanted").length;

  return (
    <div className="space-y-4">
      <Link
        href="/me"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" />
        My Collection
      </Link>

      <div className="bg-card ring-foreground/10 rounded-2xl p-4 shadow-xs ring-1">
        <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
          <p data-testid="binder-count" className="font-medium tabular-nums">
            {hydrated ? owned : "–"}/{total} collected
          </p>
          {hydrated && total > 0 && owned === total ? (
            <Badge className="bg-emerald-500 text-white dark:bg-emerald-400 dark:text-emerald-950">
              <Check data-icon="inline-start" />
              Complete
            </Badge>
          ) : null}
          <Link
            href="/me#want-list"
            data-testid="binder-wanted-count"
            className="text-muted-foreground hover:text-foreground tabular-nums underline-offset-4 hover:underline"
          >
            {hydrated ? wanted : "–"} wanted from this set
          </Link>
        </div>
        <Progress
          value={hydrated ? owned : 0}
          max={Math.max(total, 1)}
          aria-label="Set completion"
          className="mt-2 h-3"
          indicatorClassName="bg-emerald-500 dark:bg-emerald-400"
        />
      </div>

      {total === 0 ? (
        <p className="text-muted-foreground rounded-2xl border border-dashed py-12 text-center">
          This set has no cards yet.
        </p>
      ) : (
        <ol className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 md:grid-cols-6 lg:grid-cols-8">
          {slots.map(({ card, state }) => (
            <Slot
              key={card.id}
              card={card}
              state={hydrated ? state : null}
              onToggle={toggle}
            />
          ))}
        </ol>
      )}
    </div>
  );
}

// Memoized so a tap re-renders one slot, not the whole set. content-visibility
// skips layout and paint for off-screen slots in 300+ card sets; it clips at
// the slot's edge, so rings and outlines here are drawn inset.
const Slot = memo(function Slot({
  card,
  state,
  onToggle,
}: {
  card: BinderCard;
  /** `null` until the browser's lists have been read. */
  state: BinderSlotState | null;
  onToggle: (cardId: number) => void;
}) {
  const wanted = state === "wanted";
  const missing = state === "missing" || wanted;
  const label = `${card.name} #${card.number}`;

  return (
    <li
      data-testid="binder-slot"
      data-state={state ?? undefined}
      data-card-id={card.id}
      data-number={card.number}
      className="relative min-w-0 [contain-intrinsic-block-size:auto_13rem] [content-visibility:auto]"
    >
      <div className="bg-muted relative aspect-[200/280] overflow-hidden rounded-lg">
        <LazyImage
          src={card.imageUrl}
          alt={card.name}
          width={200}
          height={280}
          sizes="(max-width: 640px) 33vw, (max-width: 1024px) 25vw, 160px"
          loading="lazy"
          draggable={false}
          className={cn(
            "size-full object-cover select-none",
            missing && "opacity-40 grayscale",
          )}
        />
        {state === "covered" ? (
          <span className="absolute inset-x-1 bottom-1 truncate rounded-full bg-black/70 px-1 text-center text-[11px] font-semibold text-white">
            Via alt art
          </span>
        ) : null}
        {wanted ? (
          <span className="absolute inset-0 rounded-lg ring-3 ring-amber-500 ring-inset">
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-amber-500 py-1 text-xs font-semibold text-black">
              <Bookmark className="size-3 shrink-0 fill-current" />
              Wanted
            </span>
          </span>
        ) : null}
      </div>
      <p className="mt-1 truncate text-xs" title={card.name}>
        <span className="text-muted-foreground tabular-nums">
          #{card.number}
        </span>{" "}
        {card.name}
      </p>
      {state === "owned" ? <span className="sr-only">Owned</span> : null}
      {missing ? (
        // Laid over the slot rather than wrapping it, so the art keeps its
        // element (and loaded image) when the state changes.
        <button
          type="button"
          onClick={() => onToggle(card.id)}
          aria-pressed={wanted}
          aria-label={
            wanted
              ? `Remove ${label} from want list`
              : `Add ${label} to want list`
          }
          className="focus-visible:outline-ring active:bg-foreground/10 absolute inset-0 cursor-pointer touch-manipulation rounded-lg focus-visible:outline-2 focus-visible:-outline-offset-2"
        />
      ) : null}
    </li>
  );
});
