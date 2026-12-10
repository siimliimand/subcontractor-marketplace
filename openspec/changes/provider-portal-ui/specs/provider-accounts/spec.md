# Spec Delta — provider-accounts

## ADDED Requirements

### Requirement: Provider portal web pages
The portal SHALL serve HTML pages on `/u/` paths so a provider user can use the
capability from a browser link alone. Pages SHALL be reachable without the staff
Access guard, SHALL NOT be indexed by search engines, and SHALL NOT be cached.
The JSON API behaviour (auth, scoping, generic errors, audit) SHALL be
unchanged.

#### Scenario: Invite link opens the portal
- **WHEN** a provider user opens the portal link from an invite or login email
  (a single-use token in the URL) while not signed in
- **THEN** the token is consumed once, a session cookie is set, and the user
  lands on their company's home page; reusing the same link yields the
  generic "link not available" page that does not distinguish expired, used,
  and invalid tokens

#### Scenario: Entry page without a session
- **WHEN** a visitor opens `/u/` without a session and without a token
- **THEN** they see the entry page with a way to request a single-use login
  link by email and a way to paste a token, and no company data

#### Scenario: Requesting a login link
- **WHEN** an email address is submitted on the entry page
- **THEN** a login link is sent only when the address belongs to an active
  user, and the page response is identical either way

#### Scenario: Home page shows own company only
- **WHEN** an authenticated provider user opens the portal home page
- **THEN** they see their company's name and status, their bookings,
  availability summary, calendar feeds (masked URLs with state and staleness),
  and undisputed reviews — and never another company's data

#### Scenario: Users page is owner-only
- **WHEN** a coordinator opens the portal users page
- **THEN** the page is not served; an owner sees their company's users and can
  invite a user by email and role and disable another user, with the same
  validation, suppression, and audit behaviour as the JSON API

#### Scenario: Logout
- **WHEN** an authenticated provider user logs out
- **THEN** the session cookie is cleared and the entry page is shown

#### Scenario: Expired session behaves like no session
- **WHEN** a page is opened with an expired, invalid, or disabled-user session
- **THEN** the entry page is shown instead of company data, indistinguishably
  from never having signed in
