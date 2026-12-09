# Tasks

## 1. Page infrastructure and entry flow

- [x] 1.1 Create `src/worker/portalPages.ts` with the shared page helper: HTML shell, `escapeHtml`, response headers (`text/html`, `noindex`, `no-store`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`), and a `resolvePageUser` wrapper around `requireProviderUser` — verify with a test asserting the headers on a rendered page
- [x] 1.2 Implement `GET /u/` entry page: with an active session → `303` to `/u/home`; with `?token=` → server-side consume via `consumeProviderToken` (both invite and login purposes), set session cookie, `303` to `/u/home`; invalid/used/expired token → generic "link not available" page (404, indistinguishable states); no token → request-login-by-email form plus paste-token field
- [x] 1.3 Mount the pages routes in the portal Hono app before the JSON fallbacks and confirm all existing portal JSON tests still pass unchanged

## 2. Home page

- [x] 2.1 Extract the company-view assembler from `GET /u/company` into a shared function consumed by both the API route and the home page, so payload and page cannot drift — API tests unchanged
- [x] 2.2 Implement `GET /u/home`: company name + status, bookings (trade, dates, workers, outcome), availability summary (declarations, latest confirmation), calendar feeds (masked URLs, state, staleness, last success), undisputed reviews; no active session → redirect to the entry page
- [x] 2.3 Tests: renders own-company data from fixtures; never renders another company's rows; expired-session request is indistinguishable from signed-out

## 3. Users page (owner-only)

- [x] 3.1 Implement `GET /u/users`: owner sees the company's users (email, role, status) with invite and disable controls and a logout control; a coordinator (or any non-owner) gets the generic "not available" page — no page that confirms the users page exists
- [x] 3.2 Add inline vanilla-JS handlers calling the existing JSON API (`POST /u/users`, `POST /u/users/:id/disable`, `POST /u/auth/logout`) with `credentials: 'same-origin'`, rendering returned errors inline and refreshing the list; a "requires JavaScript" note when JS is off
- [x] 3.3 Tests: owner-only gating (coordinator blocked), invite happy path shows the invited email + status after refresh, API error mapping (`invite_suppressed`, `email_already_a_user`, `cannot_disable_self`) surfaces as page text

## 4. Emails gain portal links

- [x] 4.1 Append the portal link `<origin>/u/?token=<raw>` to invite and login email bodies, origin derived from the handled request URL (same pattern as outreach `/e/` links); raw token text stays — tests assert both link and raw token, and that mail failure still does not fail the API call

## 5. Gate, docs, deploy

- [x] 5.1 Full gate: `npm run typecheck`, `npm test` (new portal-page tests included), `npm run build` — all green
- [x] 5.2 Update `docs/implementation-plan.md` (phase-4 follow-ups: portal UI shipped) and `agents.md` operational notes (`/u/` now serves HTML pages; Access bypass apps unchanged)
- [x] 5.3 Deploy staging + production; verify with curl: anonymous `GET /u/` → 200 HTML (no Access redirect), anonymous `GET /u/home` → redirect to entry, existing JSON endpoints behave identically, and staff cockpit `/` still 302s to Access
