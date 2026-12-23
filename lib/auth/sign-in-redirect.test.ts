import { afterEach, describe, expect, it, vi } from "vitest";
import { redirectToSignIn, signInHref } from "./sign-in-redirect";

describe("signInHref", () => {
  it("returns to a safe path after sign-in", () => {
    expect(signInHref("/dex?set=a1&card=A1-1")).toBe(
      "/signin?next=%2Fdex%3Fset%3Da1%26card%3DA1-1",
    );
  });

  it("drops unsafe or missing return paths", () => {
    expect(signInHref(null)).toBe("/signin");
    expect(signInHref("https://evil.example/")).toBe("/signin");
    expect(signInHref("//evil.example")).toBe("/signin");
    expect(signInHref("/signin?next=/dex")).toBe("/signin");
  });
});

describe("redirectToSignIn", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubLocation(pathname: string, search: string) {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { pathname, search, assign } });
    return assign;
  }

  it("defaults to the current page", () => {
    const assign = stubLocation("/builder", "?v=1&deck=A1-1");
    redirectToSignIn();
    expect(assign).toHaveBeenCalledWith(
      "/signin?next=%2Fbuilder%3Fv%3D1%26deck%3DA1-1",
    );
  });

  it("uses an explicit return path when given", () => {
    const assign = stubLocation("/dex", "");
    redirectToSignIn("/dex?card=A1-1");
    expect(assign).toHaveBeenCalledWith("/signin?next=%2Fdex%3Fcard%3DA1-1");
  });
});
