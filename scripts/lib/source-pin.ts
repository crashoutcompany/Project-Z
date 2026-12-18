/**
 * Pinned upstream payload for card imports and the Cloud Agent seed sample.
 * Single source of truth: bump this SHA when a new set appears upstream, then
 * regenerate the seed sample (`pnpm exec tsx scripts/seed/generate-sample.ts`).
 */
export const PINNED_COMMIT_SHA = "4a9fbca413fbb9ef78b5249315781b501053455f";
export const SOURCE_URL = `https://raw.githubusercontent.com/marcelpanse/tcg-pocket-collection-tracker/${PINNED_COMMIT_SHA}/frontend/assets/cards.json`;
