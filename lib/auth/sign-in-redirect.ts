import { SIGN_IN_PATH } from "./config";
import { AUTH_RETURN_QUERY, safeAuthReturnPath } from "./return-path";

/** The sign-in URL that returns to `returnPath` afterwards, when it is safe. */
export function signInHref(returnPath: string | null | undefined): string {
  const safe = safeAuthReturnPath(returnPath, SIGN_IN_PATH);
  return safe
    ? `${SIGN_IN_PATH}?${AUTH_RETURN_QUERY}=${encodeURIComponent(safe)}`
    : SIGN_IN_PATH;
}

/**
 * Sends a browser whose session has ended to sign-in, coming back to
 * `returnPath` (the current page by default) afterwards. Every page but home
 * and sign-in needs a session, so this is where a reload would land anyway.
 * A full navigation, so no signed-in client state survives it.
 */
export function redirectToSignIn(returnPath?: string | null): void {
  const path =
    returnPath ?? `${window.location.pathname}${window.location.search}`;
  window.location.assign(signInHref(path));
}
