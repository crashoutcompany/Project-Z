import { afterEach, describe, it, expect, vi } from "vitest";
import { parseCardId, getSetInfo } from "../lib/set-map";
import {
  blobPathname,
  cardImageKey,
  deriveImageUrl,
  fullSizeUrl,
  resolveCardImageUrls,
} from "../lib/image-url";
import { normalizeRarity } from "../lib/rarity-map";
import { SourceCardSchema } from "../lib/source-schema";
import { PINNED_COMMIT_SHA, SOURCE_URL } from "../lib/source-pin";

describe("set-map and card id parsing", () => {
  it("parses standard set codes", () => {
    const res = parseCardId("A1-1");
    expect(res).toEqual({ setCode: "A1", number: 1 });
  });

  it("parses hyphenated set codes like P-A and P-B", () => {
    const promoA = parseCardId("P-A-12");
    expect(promoA).toEqual({ setCode: "P-A", number: 12 });

    const promoB = parseCardId("P-B-3");
    expect(promoB).toEqual({ setCode: "P-B", number: 3 });
  });

  it("parses the P-C promo series", () => {
    expect(parseCardId("P-C-13")).toEqual({ setCode: "P-C", number: 13 });
  });

  it("parses the SP1 special pack and C2 card ids", () => {
    expect(parseCardId("SP1-30")).toEqual({ setCode: "SP1", number: 30 });
    expect(parseCardId("C2-132")).toEqual({ setCode: "C2", number: 132 });
  });

  it("throws on invalid card_id format", () => {
    expect(() => parseCardId("invalid")).toThrow(/Invalid card_id format/);
  });

  it("retrieves canonical set info", () => {
    const set = getSetInfo("A1a");
    expect(set.name).toBe("Mythical Island");
    expect(set.code).toBe("A1a");
  });

  it("maps the B4b, C1 and P-C sets", () => {
    expect(getSetInfo("B4b").name).toBe("Deluxe Pack: Mega");
    expect(getSetInfo("C1").name).toBe("Dual Fusion");
    expect(getSetInfo("P-C").name).toBe("Promo-C");
  });

  it("maps the C2 and SP1 sets", () => {
    expect(getSetInfo("C2").name).toBe("Legend of the Silver Ocean");
    expect(getSetInfo("SP1").name).toBe("First Partners");
  });

  it("throws on unknown set code", () => {
    expect(() => getSetInfo("UNKNOWN")).toThrow(/Unknown set code/);
  });
});

describe("image-url derivation", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("pads numbers and derives small Limitless URL", () => {
    const url = deriveImageUrl("A1", 1);
    expect(url).toBe(
      "https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/A1/A1_001_EN_SM.webp",
    );

    const urlPromo = deriveImageUrl("P-A", 12);
    expect(urlPromo).toBe(
      "https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/P-A/P-A_012_EN_SM.webp",
    );
  });

  it("builds a stable Blob pathname from set code and number", () => {
    expect(blobPathname("A1", 1)).toBe("pocket/A1/A1_001_EN_SM.webp");
    expect(blobPathname("P-A", 12)).toBe("pocket/P-A/P-A_012_EN_SM.webp");
  });

  it("throws when uploads are requested without a Blob token", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", undefined);
    await expect(
      resolveCardImageUrls([{ setCode: "A1", number: 1 }]),
    ).rejects.toThrow(/BLOB_READ_WRITE_TOKEN is not set/);
  });

  it("falls back to source URLs on dry-run when Blob token is missing", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", undefined);
    const { urls, uploaded, reused } = await resolveCardImageUrls(
      [{ setCode: "A1", number: 1 }],
      { skipUpload: true },
    );
    expect(uploaded).toBe(0);
    expect(reused).toBe(0);
    expect(urls.get(cardImageKey("A1", 1))).toBe(deriveImageUrl("A1", 1));
  });

  it("derives full-size URL by removing _SM suffix", () => {
    const sm =
      "https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/A1/A1_001_EN_SM.webp";
    expect(fullSizeUrl(sm)).toBe(
      "https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/A1/A1_001_EN.webp",
    );
  });
});

describe("rarity normalization and tradeability", () => {
  it("maps diamond rarities correctly", () => {
    expect(normalizeRarity("◊")).toEqual({
      rarityCode: "C",
      isTradeable: true,
    });
    expect(normalizeRarity("◊◊◊◊")).toEqual({
      rarityCode: "RR",
      isTradeable: true,
    });
  });

  it("marks immersive, crown rare, and promo as non-tradeable", () => {
    expect(normalizeRarity("☆☆☆")).toEqual({
      rarityCode: "IM",
      isTradeable: false,
    });
    expect(normalizeRarity("Crown Rare")).toEqual({
      rarityCode: "UR",
      isTradeable: false,
    });
    expect(normalizeRarity("P")).toEqual({
      rarityCode: "PROMO",
      isTradeable: false,
    });
  });
});

describe("source payload", () => {
  it("accepts optional secondary_energy for dual-type cards", () => {
    const base = {
      expansion: "C1",
      card_id: "C1-42",
      image: "/images/en-US/C1-42.webp",
      name: "Mega Greninja ex",
      card_type: "pokémon",
      evolution_type: "stage2",
      rarity: "◊◊◊◊",
      ex: true,
      baby: false,
      energy: "water",
    };
    expect(
      SourceCardSchema.parse({ ...base, secondary_energy: "darkness" })
        .secondary_energy,
    ).toBe("darkness");
    expect(SourceCardSchema.parse(base).secondary_energy).toBeUndefined();
  });

  it("derives the source URL from the pinned commit", () => {
    expect(PINNED_COMMIT_SHA).toMatch(/^[0-9a-f]{40}$/);
    expect(SOURCE_URL).toContain(
      `/${PINNED_COMMIT_SHA}/frontend/assets/cards.json`,
    );
  });
});
