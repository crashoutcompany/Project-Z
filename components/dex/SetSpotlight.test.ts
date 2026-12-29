import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpotlightData } from "./load-spotlight";

const useSession = vi.fn();
vi.mock("@/lib/auth/client", () => ({ useSession: () => useSession() }));

const { SetSpotlight, SetSpotlightView } = await import("./SetSpotlight");
const { handleDismissClick, spotlightOwnedCount, spotlightProgressText } =
  await import("./spotlight-state");
const { isSpotlightDismissed, resetSpotlightDismissMemory } =
  await import("@/lib/set-spotlight");

const preview = [
  { id: 3, name: "Mew ex", rarity: "UR", imageUrl: "https://img/3.webp" },
  { id: 4, name: "Lugia ex", rarity: "IM", imageUrl: "https://img/4.webp" },
];

function renderView(owned: number | null) {
  return renderToStaticMarkup(
    createElement(SetSpotlightView, {
      code: "C2",
      setName: "Legend of the Silver Ocean",
      releaseDate: "2026-12-16T00:00:00.000Z",
      total: 236,
      owned,
      preview,
      onDismiss: () => {},
    }),
  );
}

describe("spotlightProgressText", () => {
  it("shows progress signed in and the set size signed out", () => {
    expect(spotlightProgressText(12, 236)).toBe("12 / 236 collected");
    expect(spotlightProgressText(0, 236)).toBe("0 / 236 collected");
    expect(spotlightProgressText(null, 236)).toBe("236 cards");
    expect(spotlightProgressText(null, 1)).toBe("1 card");
  });
});

describe("spotlightOwnedCount", () => {
  const cards = [
    { id: 10, rarity: "RR", printGroup: 1 },
    { id: 11, rarity: "AR", printGroup: 1 },
    { id: 12, rarity: "C" },
  ];

  it("counts owned cards in the set", () => {
    expect(spotlightOwnedCount({}, cards, [])).toBe(0);
    expect(spotlightOwnedCount({ 12: 1, 999: 3 }, cards, [])).toBe(1);
  });

  it("counts a slot covered by an alt art from another set", () => {
    const otherPrints = [{ id: 50, rarity: "SR", printGroup: 1 }];
    expect(spotlightOwnedCount({ 50: 1 }, cards, otherPrints)).toBe(2);
  });
});

describe("SetSpotlightView", () => {
  it("shows the set name, release date and card total when signed out", () => {
    const html = renderView(null);
    expect(html).toContain("Legend of the Silver Ocean");
    expect(html).toContain("Dec 16, 2026");
    expect(html).toContain("236 cards");
    expect(html).not.toContain("collected");
    expect(html).not.toContain('role="progressbar"');
  });

  it("shows collection progress when signed in", () => {
    const html = renderView(12);
    expect(html).toContain("12 / 236 collected");
    expect(html).toContain('role="progressbar"');
  });

  it("links the banner to /dex filtered by the set", () => {
    const link = renderView(null).match(
      /<a[^>]*data-testid="set-spotlight-link"[^>]*>/,
    )?.[0];
    expect(link).toContain('href="/dex?set=c2"');
  });

  it("keeps the dismiss button outside the set link", () => {
    const html = renderView(null);
    const linkEnd = html.indexOf("</a>");
    const button = html.indexOf('data-testid="set-spotlight-dismiss"');
    expect(button).toBeGreaterThan(linkEnd);
  });

  it("previews the rarest cards, and omits the strip without any", () => {
    expect(renderView(null)).toContain("Mew ex (Crown Rare)");
    const empty = renderToStaticMarkup(
      createElement(SetSpotlightView, {
        code: "C2",
        setName: "Legend of the Silver Ocean",
        releaseDate: "2026-12-16T00:00:00.000Z",
        total: 0,
        owned: null,
        preview: [],
        onDismiss: () => {},
      }),
    );
    expect(empty).not.toContain("Rarest cards");
  });
});

describe("SetSpotlight", () => {
  it("renders nothing on the server, where dismissal is unknown", () => {
    useSession.mockReturnValue({ data: null });
    const data: SpotlightData = {
      code: "C2",
      setName: "Legend of the Silver Ocean",
      releaseDate: "2026-12-16T00:00:00.000Z",
      cards: [],
      otherPrints: [],
      preview,
    };
    expect(renderToStaticMarkup(createElement(SetSpotlight, { data }))).toBe(
      "",
    );
  });
});

describe("handleDismissClick", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    resetSpotlightDismissMemory();
    store = new Map();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
      },
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it("dismisses the set without following the banner link", () => {
    const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    handleDismissClick(event, "C2");
    expect(event.preventDefault).toHaveBeenCalled();
    expect(event.stopPropagation).toHaveBeenCalled();
    expect(isSpotlightDismissed("C2")).toBe(true);
    expect(isSpotlightDismissed("C3")).toBe(false);
  });
});
