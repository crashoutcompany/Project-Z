import { expect, test, type Page } from "@playwright/test";

import { TESTER_AUTH_STATE } from "./auth-state";

const COLLECTION_KEY = "pz-collection";
const WANT_LIST_KEY = "pz-want-list";

test.use({ storageState: TESTER_AUTH_STATE });

test.beforeEach(async ({ page }) => {
  await page.goto("/me");
  await page.evaluate(() => localStorage.clear());
});

async function openFirstBinder(page: Page) {
  await page.getByTestId("set-binder-link").first().click();
  const slots = page.getByTestId("binder-slot");
  // `data-state` appears once the browser's lists have been read.
  await expect(slots.first()).toHaveAttribute("data-state", /.+/);
  return slots;
}

test("the binder has a slot per card in set-number order", async ({ page }) => {
  const setCount = await page
    .getByTestId("collection-set-count")
    .first()
    .textContent();
  const total = Number(setCount?.split("/")[1]);

  const slots = await openFirstBinder(page);
  await expect(slots).toHaveCount(total);
  const numbers = await slots.evaluateAll((items) =>
    items.map((item) => Number(item.getAttribute("data-number"))),
  );
  expect(numbers).toEqual(numbers.toSorted((a, b) => a - b));
  await expect(page.getByTestId("binder-count")).toHaveText(
    `0/${total} collected`,
  );
});

test("tapping a missing card keeps it wanted across a reload", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  const slots = await openFirstBinder(page);
  const [first, second] = [slots.nth(0), slots.nth(1)];
  const ownedId = (await second.getAttribute("data-card-id"))!;
  await page.evaluate(
    ([key, id]) => localStorage.setItem(key, JSON.stringify({ [id]: 1 })),
    [COLLECTION_KEY, ownedId] as const,
  );
  await page.reload();

  // An owned card shows as owned and has nothing to tap.
  await expect(second).toHaveAttribute("data-state", "owned");
  await expect(second.getByRole("button")).toHaveCount(0);

  await first.getByRole("button", { name: /to want list$/ }).click();
  await expect(first).toHaveAttribute("data-state", "wanted");

  await page.reload();
  await expect(first).toHaveAttribute("data-state", "wanted");
  await expect(first).toContainText("Wanted");
  await expect(page.getByTestId("binder-wanted-count")).toContainText(
    "1 wanted",
  );

  await first.getByRole("button", { name: /from want list$/ }).click();
  await expect(first).toHaveAttribute("data-state", "missing");
  expect(
    await page.evaluate((key) => localStorage.getItem(key), WANT_LIST_KEY),
  ).toBe("{}");

  // Includes hydration mismatches from reloading with stored lists.
  expect(errors).toEqual([]);
});

test("the binder fits a narrow phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openFirstBinder(page);

  const overflow = () =>
    page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
  expect(await overflow()).toBeLessThanOrEqual(0);

  // A set name with no place to break still wraps.
  await page
    .getByRole("heading", { level: 1 })
    .evaluate((h) => (h.textContent = "Supercalifragilistic".repeat(5)));
  expect(await overflow()).toBeLessThanOrEqual(0);
});
