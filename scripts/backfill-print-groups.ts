/**
 * Fill Card.printGroupKey from the attack and effect text already stored in
 * the database, so /me can group alt arts without loading that text. Cards
 * imported after the column was added already have it; this covers the rest.
 *
 *   pnpm backfill:print-groups                          # dry run (default)
 *   pnpm backfill:print-groups --write --host=<db-host> # apply
 *
 * --write requires --host to repeat the database host printed by the dry run,
 * so a stray DATABASE_URL cannot be written by accident. Rerunning is safe:
 * keys are recomputed from the stored text and only rows that differ are
 * written, so a second run reports 0 changes.
 */
import {
  printGroupKey,
  type PrintGroupSource,
} from "../lib/search/print-group";
import {
  PRINT_KEY_ATTACK_SELECT,
  PRINT_KEY_EFFECT_SELECT,
} from "../lib/search/dedupe";

export type BackfillRow = PrintGroupSource & {
  id: number;
  printGroupKey: string | null;
};
export type BackfillUpdate = { id: number; printGroupKey: string };

/** Pure: which cards need a new key, and what it is. */
export function planPrintGroupBackfill(rows: BackfillRow[]): BackfillUpdate[] {
  const updates: BackfillUpdate[] = [];
  for (const row of rows) {
    const key = printGroupKey(row);
    if (row.printGroupKey !== key)
      updates.push({ id: row.id, printGroupKey: key });
  }
  return updates;
}

/** Pure: split updates into batches for one UPDATE statement each. */
export function chunkUpdates(
  updates: BackfillUpdate[],
  size = 500,
): BackfillUpdate[][] {
  const chunks: BackfillUpdate[][] = [];
  for (let i = 0; i < updates.length; i += size) {
    chunks.push(updates.slice(i, i + size));
  }
  return chunks;
}

function databaseHost(): string {
  try {
    return new URL(process.env.DATABASE_URL ?? "").hostname;
  } catch {
    return "(unparseable DATABASE_URL)";
  }
}

async function main() {
  const write = process.argv.includes("--write");
  const confirmedHost = process.argv
    .find((a) => a.startsWith("--host="))
    ?.slice(7);
  const { default: prisma } = await import("../prisma/db");
  const host = databaseHost();
  console.log(`Database host: ${host}`);
  if (write && confirmedHost !== host) {
    throw new Error(
      `--write needs --host=${host} to confirm the target database.`,
    );
  }

  try {
    const rows = await prisma.card.findMany({
      select: {
        id: true,
        name: true,
        printGroupKey: true,
        attacks: { select: PRINT_KEY_ATTACK_SELECT },
        effects: { select: PRINT_KEY_EFFECT_SELECT },
      },
    });
    const updates = planPrintGroupBackfill(rows);
    const missing = rows.filter((r) => r.printGroupKey === null).length;
    console.log(
      `${updates.length}/${rows.length} cards would change (${missing} have no key yet).`,
    );
    if (!write) {
      console.log("Dry run; pass --write --host=<host> to apply.");
      return;
    }

    // One UPDATE per chunk, no wrapping transaction (see scripts/retag.ts):
    // each statement is atomic and a rerun only touches rows that still differ.
    let updated = 0;
    for (const chunk of chunkUpdates(updates)) {
      const ids = chunk.map((u) => u.id);
      const keys = chunk.map((u) => u.printGroupKey);
      updated += await prisma.$executeRaw`
        UPDATE "Card" AS c
        SET "printGroupKey" = v.key
        FROM UNNEST(${ids}::int[], ${keys}::text[]) AS v(id, key)
        WHERE c.card_id = v.id`;
    }
    console.log(`Updated ${updated} cards.`);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith("backfill-print-groups.ts")) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
