// The signed-in test user lives in localStorage, so each Playwright browser context is
// its own person. Tests set it directly; the fake sign-in button sets it too.
export const IDENTITY_KEY = "lendloop-e2e-identity";
const CHANGED = "lendloop-e2e-identity-changed";

export type Identity = { name: string; email: string; subject: string };

export function readIdentity(): Identity | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(IDENTITY_KEY);
  return raw ? (JSON.parse(raw) as Identity) : null;
}

export function writeIdentity(identity: Identity | null) {
  if (identity) window.localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  else window.localStorage.removeItem(IDENTITY_KEY);
  window.dispatchEvent(new Event(CHANGED));
}

export function subscribeIdentity(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The raw string, so useSyncExternalStore gets a stable snapshot. */
export function identitySnapshot(): string | null {
  return window.localStorage.getItem(IDENTITY_KEY);
}
