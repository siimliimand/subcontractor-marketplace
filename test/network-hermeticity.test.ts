import { beforeEach, describe, expect, it } from "vitest";
import { SELF, env, fetchMock } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { fetchCalendarFeeds } from "../src/worker/cron/calendar";
import { calendarBusyIntervals, calendarFeeds } from "../src/worker/db/schema";
import {
  allowTestOrigin,
  isOriginAllowlisted,
  NET_ALLOWLISTED_ORIGINS,
  originOf,
} from "./helpers/net";
import { accessHeaders, makeAccessToken } from "./helpers/access";

// SUBC-075 regression tests: the worker suite must be network-hermetic.
// Every outbound fetch under npm test either resolves through a registered
// fetchMock intercept or fails deterministically inside the calling test —
// an attempt can never open a real socket (whose disturbance previously
// surfaced as a run-failing unhandled error at suite teardown).

const db = () => drizzle(env.DB);

let authHeaders: Record<string, string>;

beforeEach(async () => {
  const { privateKey } = globalThis.__testAccessKey;
  const token = await makeAccessToken(privateKey, { email: "staff@example.com" });
  authHeaders = accessHeaders(token);
  await SELF.fetch("https://example.com/api/me", { headers: authHeaders });
  await db().delete(calendarBusyIntervals);
  await db().delete(calendarFeeds);
});

async function createProvider(): Promise<string> {
  const res = await SELF.fetch("https://example.com/api/providers", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders },
    body: JSON.stringify({
      legalName: "OÜ Hermetic",
      registrationIdentifier: "reg-hermetic-1",
      contactEmail: "hermetic@x.ee",
    }),
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

async function registerFeed(providerId: string, url: string): Promise<string> {
  const added = await SELF.fetch(`https://example.com/api/providers/${providerId}/calendar`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders },
    body: JSON.stringify({ url }),
  });
  expect(added.status).toBe(201);
  return ((await added.json()) as { id: string }).id;
}

describe("test network guard helper", () => {
  it("allowTestOrigin adds an origin and isOriginAllowlisted/originOf classify inputs", () => {
    expect(isOriginAllowlisted("https://helper.example/a")).toBe(false);
    allowTestOrigin("https://helper.example/feed.ics");
    expect(NET_ALLOWLISTED_ORIGINS.has("https://helper.example")).toBe(true);
    expect(isOriginAllowlisted("https://helper.example/other")).toBe(true);
    expect(isOriginAllowlisted(new URL("https://helper.example/x"))).toBe(true);
    expect(isOriginAllowlisted(new Request("https://helper.example/y"))).toBe(true);
    expect(isOriginAllowlisted("https://blocked.example/x")).toBe(false);
    expect(isOriginAllowlisted("not a url")).toBe(false);
    expect(originOf("https://helper.example/a/b?q=1")).toBe("https://helper.example");
    expect(originOf("not a url")).toBeNull();
  });
});

describe("network hermeticity", () => {
  it("an outbound fetch to an unregistered origin fails deterministically inside the test", async () => {
    const message = await fetch("https://unregistered.invalid/feed.ics").then(
      () => "resolved",
      (e: unknown) => (e instanceof Error ? e.message : String(e)),
    );
    // The failure is the guard's deterministic error naming the origin —
    // NOT a network error (ENOTFOUND / socket close would prove a real
    // connection attempt happened).
    expect(message).toContain("Test network guard (SUBC-075)");
    expect(message).toContain("https://unregistered.invalid");
    expect(message).not.toContain("ENOTFOUND");
    expect(message).not.toContain("other side closed");
  });

  it("the calendar feed fetch path stays lifecycle-owned with the network unreachable", async () => {
    const provider = await createProvider();
    const feedId = await registerFeed(provider, "https://blocked.example/feed.ics");
    // Seed a last-good interval: a failed fetch must preserve it.
    await db().insert(calendarBusyIntervals).values({
      feedId,
      companyId: provider,
      startUtc: "2026-11-02T09:00:00.000Z",
      endUtc: "2026-11-02T17:00:00.000Z",
    });

    const result = await fetchCalendarFeeds(db(), { now: new Date("2026-05-04T08:00:00.000Z") });
    expect(result.fetched).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.outcomes[0]!.ok).toBe(false);
    // The failure is the deterministic guard error, recorded as the feed
    // outcome — awaited and caught inside the test lifecycle, never an
    // unhandled error.
    expect(result.outcomes[0]!.error).toContain("non-allowlisted origin");
    expect(result.outcomes[0]!.error).toContain("https://blocked.example");

    const intervals = await db().select().from(calendarBusyIntervals);
    expect(intervals).toHaveLength(1);
    const row = (await db().select().from(calendarFeeds).where(eq(calendarFeeds.id, feedId)))[0]!;
    expect(row.failCount).toBe(1);
    expect(row.nextAttemptAt).not.toBeNull();
  });

  it("the Access JWKS intercept responds as registered", async () => {
    // The first authenticated request makes jose fetch the certs URL from
    // the setup-registered intercept (persist) — no real network.
    const res = await SELF.fetch("https://example.com/api/me", { headers: authHeaders });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { email?: string };
    expect(body.email).toBe("staff@example.com");
  });

  it("a registered feed-host intercept responds as registered", async () => {
    const provider = await createProvider();
    const feedId = await registerFeed(provider, "https://ics.test/feed/basic.ics");

    fetchMock
      .get("https://ics.test")
      .intercept({ path: "/feed/basic.ics" })
      .reply(
        200,
        [
          "BEGIN:VCALENDAR",
          "BEGIN:VEVENT",
          "DTSTART:20260610T090000Z",
          "DTEND:20260610T170000Z",
          "END:VEVENT",
          "END:VCALENDAR",
        ].join("\r\n"),
        { headers: { "Content-Type": "text/calendar" } },
      )
      .persist();

    const result = await fetchCalendarFeeds(db(), { now: new Date("2026-05-04T08:00:00.000Z") });
    expect(result.ok).toBe(1);
    expect(result.outcomes[0]!.ok).toBe(true);
    expect(result.outcomes[0]!.intervals).toBe(1);
    const intervals = await db().select().from(calendarBusyIntervals);
    expect(intervals).toHaveLength(1);
    expect(intervals[0]!.feedId).toBe(feedId);
  });
});
