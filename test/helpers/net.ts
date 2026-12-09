// SUBC-075: outbound-network hermeticity guard for the worker test suite.
//
// The vitest-pool-workers MockAgent defaults net-connect to ENABLED, so an
// outbound fetch whose origin has no registered fetchMock intercept silently
// reaches the real internet; a disturbed socket there surfaces as a teardown
// unhandled error that fails an otherwise fully green run (the production
// defect this task fixes). This helper wraps the worker-side global fetch so
// any attempt outside the explicit allowlist fails deterministically inside
// the calling test, regardless of fetchMock activation state (closing the
// inactive-mock window that disableNetConnect cannot cover).
//
// A test that needs a new outbound host must BOTH register a fetchMock
// intercept for it (so responses are mocked) and add the origin here via
// allowTestOrigin(...) (so the guard lets the attempt reach the intercept).

export const NET_ALLOWLISTED_ORIGINS = new Set<string>();

const GUARD_MARKER = "__subc075FetchGuardInstalled";

type FetchInput = Parameters<typeof fetch>[0];

/** Normalize an origin string to `URL.origin` form, or null if unparseable. */
export function normalizeOrigin(origin: string): string | null {
  try {
    return new URL(origin).origin;
  } catch {
    return null;
  }
}

/** Extract the origin of a fetch input (string URL, URL, or Request). */
export function originOf(input: FetchInput): string | null {
  try {
    if (typeof input === "string") return new URL(input).origin;
    if (input instanceof URL) return input.origin;
    return new URL(input.url).origin;
  } catch {
    return null;
  }
}

export function allowTestOrigin(origin: string): void {
  const normalized = normalizeOrigin(origin);
  if (normalized) NET_ALLOWLISTED_ORIGINS.add(normalized);
}

export function isOriginAllowlisted(input: FetchInput): boolean {
  const origin = originOf(input);
  return origin !== null && NET_ALLOWLISTED_ORIGINS.has(origin);
}

/**
 * Wrap the previous global fetch with the allowlist guard. Installing twice
 * is a no-op (marker-checked), so re-running the setup file is safe.
 */
export function installFetchGuard(previous: typeof fetch): typeof fetch {
  const previousMarked = previous as typeof fetch & { [GUARD_MARKER]?: boolean };
  if (previousMarked[GUARD_MARKER]) return previous;
  const guarded: typeof fetch = (input, init) => {
    if (!isOriginAllowlisted(input)) {
      const origin = originOf(input) ?? String(input);
      // Rejected promise (not a synchronous throw): callers that await and
      // catch see the deterministic failure; an unawaited misuse still fails
      // the run deterministically as an unhandled rejection naming the
      // origin instead of silently opening a socket.
      return Promise.reject(
        new Error(
          `Test network guard (SUBC-075): outbound fetch to non-allowlisted origin "${origin}" — register a fetchMock intercept and allowTestOrigin it.`,
        ),
      );
    }
    return previous(input, init);
  };
  (guarded as typeof fetch & { [GUARD_MARKER]?: boolean })[GUARD_MARKER] = true;
  return guarded;
}
