import { beforeEach, describe, expect, it } from "vitest";
import { SELF, env } from "cloudflare:test";
import { makeAccessToken, accessHeaders } from "./helpers/access";
import {
  auditEvents,
  companies,
  emailSuppressions,
  providerUsers,
} from "../src/worker/db/schema";
import { drizzle } from "drizzle-orm/d1";import { providerPortal } from "../src/worker/providerPortal";
import { issueProviderToken, signSession } from "../src/worker/providerAuth";
import { stubSendEnv } from "./helpers/email";

const db = () => drizzle(env.DB);
const SECRET = env.EMAIL_TOKEN_SECRET;

let authHeaders: Record<string, string>;

beforeEach(async () => {
  const { privateKey } = globalThis.__testAccessKey;
  const token = await makeAccessToken(privateKey, { email: "staff@example.com" });
  authHeaders = accessHeaders(token);
  await SELF.fetch("https://example.com/api/me", { headers: authHeaders });
  await db().delete(providerUsers);
  await db().delete(emailSuppressions);
  await db().delete(auditEvents);
  await db().delete(companies);
});

async function createCompany(suffix: string): Promise<{ id: string; legalName: string }> {
  const res = await SELF.fetch("https://example.com/api/providers", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders },
    body: JSON.stringify({
      legalName: `OÜ Portal ${suffix} ${Math.random().toString(36).slice(2, 7)}`,
      registrationIdentifier: `reg-portal-${suffix}-${Date.now()}`,
      contactEmail: `${suffix}@x.ee`,
    }),
  });
  return (await res.json()) as { id: string; legalName: string };
}

/** Staff-provisions an owner (invited state) and returns the user id. */
async function addCompanyUser(
  companyId: string,
  email: string,
  role: "owner" | "coordinator",
): Promise<string> {
  const res = await SELF.fetch(`https://example.com/api/providers/${companyId}/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders },
    body: JSON.stringify({ email, role }),
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

function portalGet(
  path: string,
  headers: Record<string, string> = {},
  e: typeof env = env,
) {
  return providerPortal.request(`https://example.com${path}`, { headers }, e);
}

/** Signs in through the portal link itself — the flow under test. */
async function loginViaLink(
  userId: string,
  purpose: "provider_invite" | "provider_login" = "provider_invite",
): Promise<string> {
  const { raw } = await issueProviderToken(db(), { userId, purpose, secret: SECRET });
  const res = await portalGet(`/u/?token=${raw}`);
  expect(res.status).toBe(303);
  return res.headers.get("Set-Cookie")!.split(";")[0]!;
}

describe("portal page responses", () => {
  it("entry page: public headers, no company data, request-login and token forms", async () => {
    const company = await createCompany("entry");
    const res = await portalGet("/u/");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/html");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    const html = await res.text();
    expect(html).toContain("Request a login link");
    expect(html).toContain('action="/u/"');
    expect(html).not.toContain(company.legalName);
  });

  it("/u redirects to /u/ so the bare path cannot fall through to the staff SPA", async () => {
    const res = await portalGet("/u");
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe("/u/");
  });
});

describe("token link sign-in", () => {
  it("invite link consumes once, sets the session, lands on home; replay is generic", async () => {
    const company = await createCompany("link");
    const userId = await addCompanyUser(company.id, "owner@firm.ee", "owner");
    const { raw } = await issueProviderToken(db(), {
      userId,
      purpose: "provider_invite",
      secret: SECRET,
    });

    const res = await portalGet(`/u/?token=${raw}`);
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe("/u/home");
    const cookie = res.headers.get("Set-Cookie")!;
    expect(cookie).toContain("provider_session=");

    const home = await portalGet("/u/home", { Cookie: cookie.split(";")[0]!, Accept: "text/html" });
    expect(home.status).toBe(200);
    const html = await home.text();
    expect(html).toContain(company.legalName);
    expect(home.headers.get("X-Robots-Tag")).toBe("noindex");

    // The link is single-use: replay renders the same generic page as an
    // invalid or expired token, with no session issued.
    const replay = await portalGet(`/u/?token=${raw}`);
    expect(replay.status).toBe(404);
    expect(await replay.text()).toContain("Link not available");
    expect(replay.headers.get("Set-Cookie")).toBeNull();
  });

  it("login-purpose tokens sign in through the same link", async () => {
    const company = await createCompany("login");
    const userId = await addCompanyUser(company.id, "owner@firm.ee", "owner");
    await loginViaLink(userId, "provider_invite"); // activates the user
    const cookie = await loginViaLink(userId, "provider_login");

    const home = await portalGet("/u/home", { Cookie: cookie, Accept: "text/html" });
    expect(home.status).toBe(200);
    expect(await home.text()).toContain(company.legalName);
  });
});

describe("request-login flow (uniform, portal-linked email)", () => {
  it("no-JS form POST sends a portal link for known users and answers identically for unknown ones", async () => {
    const company = await createCompany("form");
    const userId = await addCompanyUser(company.id, "owner@firm.ee", "owner");
    await loginViaLink(userId); // activates the user — login links go to active users only
    const { stubEnv, sent } = stubSendEnv();
    const form = { "Content-Type": "application/x-www-form-urlencoded" };

    const known = await providerPortal.request(
      "https://example.com/u/",
      { method: "POST", headers: form, body: new URLSearchParams({ email: "owner@firm.ee" }).toString() },
      stubEnv,
    );
    expect(known.status).toBe(200);
    expect(sent.length).toBe(1);
    expect(sent[0]!.to).toBe("owner@firm.ee");
    expect(sent[0]!.text).toContain("/u/?token=");
    expect(sent[0]!.text).toContain("valid 3 days");
    const knownHtml = await known.text();
    expect(knownHtml).toContain("If the address is registered");

    const unknown = await providerPortal.request(
      "https://example.com/u/",
      { method: "POST", headers: form, body: new URLSearchParams({ email: "nobody@x.ee" }).toString() },
      stubEnv,
    );
    expect(unknown.status).toBe(200);
    expect(sent.length).toBe(1); // no mail for unknown addresses
    expect(await unknown.text()).toBe(knownHtml); // identical page
  });

  it("JSON request-login gains the portal link; invite emails too", async () => {
    const company = await createCompany("jsonmail");
    const userId = await addCompanyUser(company.id, "owner@firm.ee", "owner");
    const { stubEnv, sent } = stubSendEnv();

    // Owner signs in, then invites — the invite email carries the link.
    const ownerCookie = await loginViaLink(userId);
    await providerPortal.request("https://example.com/u/users", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie },
      body: JSON.stringify({ email: "second@firm.ee", role: "coordinator" }),
    }, stubEnv);

    await providerPortal.request("https://example.com/u/auth/request-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@firm.ee" }),
    }, stubEnv);

    expect(sent.length).toBe(2);
    for (const mail of sent) {
      expect(mail.text).toContain("/u/?token=");
      expect(mail.text).toContain("Or paste this code");
    }
  });
});

describe("home page", () => {
  it("no session redirects to the entry page; expired sessions are indistinguishable", async () => {
    await createCompany("expired");
    const anon = await portalGet("/u/home", { Accept: "text/html" });
    expect(anon.status).toBe(303);
    expect(anon.headers.get("Location")).toBe("/u/");

    const company = await createCompany("expired2");
    const userId = await addCompanyUser(company.id, "owner@firm.ee", "owner");
    const expired = await signSession(
      { userId, companyId: company.id, role: "owner" },
      SECRET,
      new Date(Date.now() - 13 * 3_600 * 1000), // session TTL is 12h
    );
    const dead = await portalGet("/u/home", {
      Cookie: `provider_session=${expired}`,
      Accept: "text/html",
    });
    expect(dead.status).toBe(303);
    expect(dead.headers.get("Location")).toBe("/u/");
    expect(dead.headers.get("Set-Cookie")).toBeNull();
  });

  it("renders own company only — never another company's rows", async () => {
    const mine = await createCompany("mine");
    const other = await createCompany("other");
    const userId = await addCompanyUser(mine.id, "owner@firm.ee", "owner");
    await addCompanyUser(other.id, "other-owner@firm.ee", "owner");
    const cookie = await loginViaLink(userId);

    const home = await portalGet("/u/home", { Cookie: cookie, Accept: "text/html" });
    expect(home.status).toBe(200);
    const html = await home.text();
    expect(html).toContain(mine.legalName);
    expect(html).toContain("Bookings");
    expect(html).toContain("Calendar feeds");
    expect(html).toContain("Reviews");
    // The home page ships the click-handler script so its nav logout control works.
    expect(html).toContain('api("/u/auth/logout")');
    expect(html).not.toContain(other.legalName);
    expect(html).not.toContain("other-owner@firm.ee");
  });
});

describe("users page (owner-only, content-negotiated)", () => {
  it("owner sees the list and controls; coordinator gets the generic page; JSON API unchanged", async () => {
    const company = await createCompany("users");
    const ownerId = await addCompanyUser(company.id, "owner@firm.ee", "owner");
    const coordId = await addCompanyUser(company.id, "coord@firm.ee", "coordinator");
    const ownerCookie = await loginViaLink(ownerId);
    const coordCookie = await loginViaLink(coordId);

    const page = await portalGet("/u/users", { Cookie: ownerCookie, Accept: "text/html" });
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("owner@firm.ee");
    expect(html).toContain("coord@firm.ee");
    expect(html).toContain('id="invite-form"');
    expect(html).toContain('data-action="disable"');
    expect(html).toContain('data-action="logout"');
    // No self-disable control for the owner's own row.
    expect(html).not.toContain(`data-user-id="${ownerId}"`);
    expect(html).toContain(`data-user-id="${coordId}"`);

    // Coordinator's page view is indistinguishable from a bad link.
    const coordPage = await portalGet("/u/users", { Cookie: coordCookie, Accept: "text/html" });
    expect(coordPage.status).toBe(404);
    const coordHtml = await coordPage.text();
    expect(coordHtml).toContain("Link not available");
    expect(coordHtml).not.toContain("coord@firm.ee");

    // The JSON API keeps its exact prior behaviour for both roles.
    const ownerJson = await portalGet("/u/users", {
      Cookie: ownerCookie,
      Accept: "application/json",
    });
    expect(ownerJson.status).toBe(200);
    const ownerBody = (await ownerJson.json()) as { users: Array<{ email: string }> };
    expect(ownerBody.users.map((u) => u.email)).toContain("owner@firm.ee");

    const coordJson = await portalGet("/u/users", {
      Cookie: coordCookie,
      Accept: "application/json",
    });
    expect(coordJson.status).toBe(403);
    expect(((await coordJson.json()) as { error: string }).error).toBe("owner_only");
  });
});
