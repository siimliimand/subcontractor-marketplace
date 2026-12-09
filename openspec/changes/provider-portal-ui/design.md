# Design

## Context

The worker already dispatches `/u/*` to `providerPortal` (Hono) before every
other branch (`src/worker/index.ts`), with Access bypass applications live on
both environments. Auth is single-use expiring email tokens → HMAC session
cookie (`provider_session`, HttpOnly/Secure/SameSite=Lax, 12 h). The existing
public HTML precedent is the `/e/`, `/t/` token pages
(`src/worker/email/public.ts`): inline HTML strings built in the Worker,
`noindex`, `no-store`, escaped output, no client framework. The JSON API
surface (`/u/auth/*`, `/u/me`, `/u/company`, `/u/users*`) is tested and
deployed and must not change.

## Goals / Non-Goals

**Goals:**

- A provider can go from email link to signed-in company view with nothing but
  a browser.
- Zero new build tooling, dependencies, or wrangler config.
- Reuse the JSON API for all mutations so auth/scoping/audit paths stay single.

**Non-Goals:**

- No new write capabilities (no availability editing, response management, or
  feed registration in the portal — those remain staff-side).
- No i18n (English, consistent with the `/e/` pages), no styling system, no
  client framework, no SPA.
- No change to Access configuration or the staff cockpit.

## Decisions

**D1 — Server-rendered HTML pages, not a second SPA.**
The `/e/` pages prove the pattern: for short, low-interaction flows, inline
HTML in the Worker is the smallest safe surface (no bundling, no assets
routing around the staff SPA, no CORS/auth drift). A second SPA would need a
separate build target and asset-path handling under `/u/` for no user
benefit. Implemented as: pure view-model assembly (`companyView`) and HTML
renderers in `src/worker/portalPages.ts`; the route handlers live in
`providerPortal.ts` next to the session-cookie and mail helpers they share,
so the dependency graph stays one-directional (providerPortal →
portalPages, never back).

**D2 — Token links are consumed server-side via `GET /u/?token=…`.**
The page handler reads the token from the query, consumes it through the
existing `consumeProviderToken` (accepting both invite and login purposes —
the email recipient cannot tell them apart and shouldn't have to), sets the
session cookie on a `303` redirect to `/u/home`. Alternatives rejected:
client-side consumption via `POST /u/auth/accept` (would need JS before the
user sees anything, and purpose selection in the browser); a new
unified-purpose API route (API churn for no server-side benefit — the page
handler can branch on purpose internally). Token-in-URL matches the `/e/`
pages' established exposure model; responses are `no-store`.

**D3 — Pages render server-side from direct DB reads; mutations go through
the JSON API from inline JS.**
Reads: the home page runs the same queries as `GET /u/company` (shared
assembler function extracted so API and page cannot drift). Mutations (invite,
disable, logout, request-login): three-to-five-line inline `fetch` calls with
`credentials: 'same-origin'`, reusing the existing JSON routes including their
validation, suppression checks, audit events, and owner-only checks — no
logic duplication. If JS is disabled, pages remain readable; action buttons
show a graceful "requires JavaScript" note. Alternative (HTML form endpoints
reimplementing the rules) duplicates auth and audit paths — rejected.

**D4 — Every page branches on the session exactly one way.**
A single `resolvePageUser` helper wraps `requireProviderUser`: any request
without an active session (none, expired, disabled user) gets the entry page
or a redirect to `/u/`, indistinguishably — mirroring the API's generic-error
rule. The users page additionally checks `role === 'owner'` and renders the
generic "not available" page for coordinators rather than a 403 page that
confirms the page exists.

**D5 — Emails gain the portal URL; raw token text stays.**
Invite and login mail bodies append a portal link (`<origin>/u/?token=<raw>`)
where `<origin>` is derived at send time from the handled request
(`new URL(c.req.url).origin`) — the same config-free pattern the outreach
sender uses for `/e/` links (`appBaseUrl`, `emailOutreach.ts`). The raw token
remains in the body as a fallback for pilot-stage manual relaying. Mail
failure still never fails the API call.

**D6 — Page response headers mirror the `/e/` pages.**
`Content-Type: text/html; charset=utf-8`, `X-Robots-Tag: noindex`,
`Cache-Control: no-store` on every portal page, plus `X-Frame-Options: DENY`
(clickjacking: pages act on a session). All interpolated values go through
the same `escapeHtml` used by the public pages. No inline `style` blocks
beyond the minimal layout already used on `/e/` pages; no third-party assets.

**D7 — Invite-token display stays in the API response only.**
`POST /u/users` returns `inviteToken` (needed when no mailer is wired, e.g.
local dev). The users page surfaces whatever the API returns; it does not
construct links itself. In production the email carries the link; the page
shows the invited email + status from the refreshed list.

**D8 — `GET /u/users` is content-negotiated (`Accept: text/html` → page).**
The users page and the JSON list share one path: browser navigation sends
`Accept: text/html` and gets the page (owner) or the generic "not available"
page (coordinator); every other request — the page's own inline-JS refresh
calls included, which send `Accept: application/json` — gets the JSON API
byte-for-byte unchanged, including `403 owner_only`. Alternatives rejected:
a separate page path (ugly, two URLs for one view) and moving the JSON route
( breaks the "JSON stays compatible" constraint). The entry page needs no
negotiation — its forms are plain HTML (GET token / POST email), so the
sign-in flow works with JavaScript disabled entirely.

## Risks / Trade-offs

- **Token in URL history/referrers** — same trade-off the `/e/` flow already
  accepted; single-use + 3-day expiry bounds it, `no-store` keeps pages out
  of shared caches, and `Referrer-Policy: no-referrer` is added to portal
  pages so the token never leaks via outbound references (there are none, but
  the header is free).
- **Inline JS is untested by vitest-pool-workers** (no DOM) — acceptable: the
  JS only replays JSON calls that are already fully tested; tests cover the
  server-rendered HTML, the server-side token consumption, and gating.
- **Login CSRF** — the session cookie is SameSite=Lax and every mutation is a
  JSON POST (not a form submit), so cross-site form posts cannot carry the
  cookie; consistent with the API's existing posture.
- **Page drift from API payloads** — mitigated by D3's shared assembler: the
  home page and `GET /u/company` consume the same function, so a payload
  change breaks one test, not a contract.
