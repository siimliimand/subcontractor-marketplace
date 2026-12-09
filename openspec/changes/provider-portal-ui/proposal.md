# Proposal

## Why

The phase-4 provider portal shipped as a JSON-only API (`/u/*`). There is no HTML
page at `/u/` — a provider who opens an invite or login link today receives a
404 JSON body. The multi-user accounts capability (owner invite/disable, company
visibility) is therefore unusable by providers themselves; staff must relay raw
tokens and relay what the provider would want to see. Confirmed during the
2026-10-22 UI verification pass.

## What Changes

- Server-rendered HTML pages served by the Worker on `/u/` paths — public
  (no Access guard), the same pattern as the existing `/e/` and `/t/` token
  pages (inline HTML, `noindex`, `no-store`, no client framework, no new build
  tooling):
  - **Entry page `/u/`**: token from the link (`?token=…`) is consumed
    server-side (invite or login purpose) → session cookie → redirect to the
    home page; without a token it offers "request a login link by email" and a
    paste-token field.
  - **Home page `/u/home`**: the provider's own company view — legal name and
    status, bookings (trade, dates, workers, outcome), availability summary
    (declarations, latest confirmation), calendar feeds (masked URLs, state,
    staleness, last success), undisputed reviews. Data identical to
    `GET /u/company`.
  - **Users page `/u/users`** (owner-only): list users with roles and status,
    invite by email + role, disable a user. Actions call the existing JSON API
    with a few lines of inline vanilla JS using the session cookie.
  - **Logout** back to the entry page via the existing `POST /u/auth/logout`.
- Invite and login emails gain a portal URL (`…/u/?token=…`) alongside the raw
  token text.
- No change to the auth model (single-use expiring tokens, HMAC session
  cookie), company scoping, generic-error behaviour, suppression handling, or
  audit logging.

## Capabilities

### New Capabilities

<!-- none — this change is the web surface of an existing capability -->

### Modified Capabilities

- `provider-accounts`: adds a requirement for the portal web pages (entry,
  home, users, logout) on top of the existing auth, scoping, and owner
  management requirements, which are unchanged.

## Impact

- `src/worker/providerPortal.ts` (or a sibling pages module it mounts): new
  GET HTML routes plus server-side token consumption for the link flow; the
  existing JSON routes stay byte-for-byte compatible.
- `src/worker/index.ts`: no routing change — `/u/*` already dispatches to the
  portal before the Access-guarded branches.
- Emails issued in `providerPortal.ts` (invite, login) gain the portal URL.
- Tests: vitest-pool-workers coverage for page rendering, the token-link
  flow, auth gating (401 → login page, non-owner → no users page), and HTML
  escaping.
- No migrations, no new bindings, no new flags, no wrangler config change
  (the `/u/*` Access bypass apps already exist in staging and production).
