"use client";

import { useSyncExternalStore } from "react";

const subscribeNever = () => () => {};

/**
 * The current path and query, for sign-in return links. The server has no
 * `window`, so its snapshot is `null`; callers fall back to plain sign-in.
 */
export function useCurrentPath(): string | null {
  return useSyncExternalStore(
    subscribeNever,
    () => `${window.location.pathname}${window.location.search}`,
    () => null,
  );
}
