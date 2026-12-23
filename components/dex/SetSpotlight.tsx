"use client";

import type { MouseEvent } from "react";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { Sparkles, X } from "lucide-react";
import LazyImage from "@/components/LazyImage";
import { Progress } from "@/components/ui/progress";
import { RaritySymbol } from "@/components/CardBrowser/RarityFilter";
import { useSession } from "@/lib/auth/client";
import {
  type Collection,
  type CompletionCard,
  computeCompletion,
  ownedCardIds,
} from "@/lib/collection";
import { useCollection } from "@/lib/collection/use-collection";
import { getRarityInfo } from "@/lib/rarity";
import {
  dexSetHref,
  dismissSpotlight,
  formatReleaseDate,
  isSpotlightDismissed,
  SPOTLIGHT_DISMISS_PREFIX,
} from "@/lib/set-spotlight";
import type { SpotlightData, SpotlightPreviewCard } from "./load-spotlight";

// --- Dismissal store ----------------------------------------------------------

const listeners = new Set<() => void>();

function notifyDismissChange(): void {
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  if (event.key === null || event.key.startsWith(SPOTLIGHT_DISMISS_PREFIX)) {
    notifyDismissChange();
  }
}

function subscribeDismiss(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

/**
 * The server cannot read localStorage, so it renders the banner hidden and the
 * client shows it after hydration unless this set was dismissed. That way a
 * dismissed banner never flashes back in on load.
 */
function useSpotlightDismissed(code: string): boolean {
  return useSyncExternalStore(
    subscribeDismiss,
    () => isSpotlightDismissed(code),
    () => true,
  );
}

/**
 * The dismiss button's click: records the dismissal and keeps the click from
 * reaching the banner's set link.
 */
export function handleDismissClick(
  event: Pick<MouseEvent, "preventDefault" | "stopPropagation">,
  code: string,
): void {
  event.preventDefault();
  event.stopPropagation();
  dismissSpotlight(code);
  notifyDismissChange();
}

/**
 * Cards of the set the collection covers, by the same rule as set completion
 * on /me: an alt art owned from another set fills its slot too.
 */
export function spotlightOwnedCount(
  collection: Collection,
  cards: CompletionCard[],
  otherPrints: CompletionCard[],
): number {
  const ownedIds = ownedCardIds(collection, [...cards, ...otherPrints]);
  return computeCompletion(collection, cards, ownedIds).owned;
}

// --- Banner -------------------------------------------------------------------

export function SetSpotlight({ data }: { data: SpotlightData }) {
  const dismissed = useSpotlightDismissed(data.code);
  const { data: session } = useSession();
  const { collection } = useCollection();
  const signedIn = Boolean(session?.user);

  const owned = useMemo(
    () =>
      signedIn
        ? spotlightOwnedCount(collection, data.cards, data.otherPrints)
        : null,
    [signedIn, collection, data.cards, data.otherPrints],
  );

  const onDismiss = useCallback(
    (event: MouseEvent<HTMLButtonElement>) =>
      handleDismissClick(event, data.code),
    [data.code],
  );

  if (dismissed) return null;

  return (
    <SetSpotlightView
      code={data.code}
      setName={data.setName}
      releaseDate={data.releaseDate}
      total={data.cards.length}
      owned={owned}
      preview={data.preview}
      onDismiss={onDismiss}
    />
  );
}

export type SetSpotlightViewProps = {
  code: string;
  setName: string;
  releaseDate: string;
  total: number;
  /** Cards collected; `null` when signed out, which shows the set size instead. */
  owned: number | null;
  preview: SpotlightPreviewCard[];
  onDismiss: (event: MouseEvent<HTMLButtonElement>) => void;
};

/** "12 / 236 collected" signed in, "236 cards" signed out. */
export function spotlightProgressText(
  owned: number | null,
  total: number,
): string {
  if (owned === null) return `${total} ${total === 1 ? "card" : "cards"}`;
  return `${owned} / ${total} collected`;
}

export function SetSpotlightView({
  code,
  setName,
  releaseDate,
  total,
  owned,
  preview,
  onDismiss,
}: SetSpotlightViewProps) {
  const released = formatReleaseDate(releaseDate);

  return (
    <section
      aria-label="New set spotlight"
      data-testid="set-spotlight"
      className="bg-card ring-foreground/10 relative mb-6 overflow-hidden rounded-2xl shadow-xs ring-1"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(239,68,68,0.10),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(239,68,68,0.18),transparent_60%)]"
      />
      <Link
        href={dexSetHref(code)}
        data-testid="set-spotlight-link"
        aria-label={`Browse ${setName} in the Dex`}
        className="focus-visible:ring-ring/50 relative flex items-center gap-4 rounded-2xl p-4 pr-12 outline-none focus-visible:ring-3 sm:gap-6 sm:p-5 sm:pr-14"
      >
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2.5 py-0.5 text-xs font-medium tracking-wide text-red-600 uppercase dark:text-red-400">
            <Sparkles aria-hidden className="size-3" />
            New set
          </p>
          <h2 className="mt-2 text-lg leading-tight font-semibold break-words sm:text-xl">
            {setName}
          </h2>
          <p className="text-muted-foreground mt-0.5 text-sm">
            {code} · Released{" "}
            <time dateTime={releaseDate.slice(0, 10)}>{released}</time>
          </p>
          <div className="mt-3 flex max-w-sm items-center gap-3">
            {owned !== null ? (
              <Progress
                value={owned}
                max={Math.max(total, 1)}
                className="h-2 flex-1"
                indicatorClassName="bg-emerald-500 dark:bg-emerald-400"
                aria-label={`${setName} collection progress`}
              />
            ) : null}
            <span
              data-testid="set-spotlight-progress"
              className="text-sm font-medium tabular-nums"
            >
              {spotlightProgressText(owned, total)}
            </span>
          </div>
        </div>
        {preview.length > 0 ? (
          <ul
            aria-label={`Rarest cards in ${setName}`}
            className="flex shrink-0 items-end"
          >
            {preview.map((card, index) => (
              // Cards overlap a little, like a fanned hand.
              <li
                key={card.id}
                className={index > 0 ? "-ml-6 sm:-ml-4" : undefined}
              >
                <div className="relative w-14 sm:w-20">
                  <LazyImage
                    src={card.imageUrl}
                    alt={`${card.name} (${getRarityInfo(card.rarity).name})`}
                    width={80}
                    height={112}
                    sizes="80px"
                    loading="eager"
                    className="ring-background aspect-[5/7] w-full rounded-md object-cover shadow-md ring-2 select-none"
                  />
                  <span className="bg-background/85 absolute bottom-1 left-1/2 hidden -translate-x-1/2 rounded-full px-1.5 py-0.5 shadow-xs sm:inline-flex">
                    <RaritySymbol rarity={card.rarity} className="h-3" />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </Link>
      <button
        type="button"
        data-testid="set-spotlight-dismiss"
        onClick={onDismiss}
        aria-label={`Dismiss the ${setName} spotlight`}
        className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 absolute top-2 right-2 flex size-8 items-center justify-center rounded-full outline-none focus-visible:ring-3"
      >
        <X aria-hidden className="size-4" />
      </button>
    </section>
  );
}
