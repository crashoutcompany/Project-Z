import prisma from "@/prisma/db";

/**
 * Cheap fingerprint of the catalog so `"use cache"` entries miss after an
 * import. Auto-import writes production without a redeploy or
 * `revalidateTag("catalog")`; passing this stamp into cached loaders is
 * what used to happen when a new build dropped the cache.
 */
export async function catalogCacheStamp(): Promise<string> {
  const [setCount, agg] = await Promise.all([
    prisma.set.count(),
    prisma.card.aggregate({ _max: { updatedAt: true } }),
  ]);
  return `${setCount}:${agg._max.updatedAt?.toISOString() ?? "none"}`;
}
