import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import RequestDetail from "../../src/ui/pages/RequestDetail";
import type { ComparisonGroup, RequestDetailData } from "../../src/ui/requestTypes";
import { renderWithRouter, setupFetchStub } from "./helpers";

const detail = (comparison: ComparisonGroup[] = []): RequestDetailData => ({
  request: {
    id: "r1",
    title: "Kitchen renovation",
    description: "Full gut renovation",
    location: "Tallinn",
    trade: "electrical",
    startDate: "2026-02-01",
    crewSize: 3,
    budget: null,
    duration: null,
    notes: null,
    pmName: "Mari",
    status: "draft",
    cancelledBy: null,
    cancelReason: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
  trades: [{ trade: "electrical", isPrimary: true }],
  responses: [],
  bookings: [],
  bookingRequests: [],
  holds: [],
  comparison,
  outreach: [],
  timeEntries: [],
  events: [],
});

const comparisonGroup = (
  verification: { registeredActive: boolean; tradeNotification: boolean } | undefined,
): ComparisonGroup[] => [
  {
    trade: "electrical",
    isPrimary: true,
    entries: [
      {
        responseId: "res1",
        companyId: "p1",
        legalName: "OÜ Katsetaja",
        type: "invite",
        workersCount: 3,
        availableFrom: "2026-02-01",
        reason: null,
        receivedAt: "2026-01-05T00:00:00Z",
        availability: { label: "current", confirmedWorkers: 3 },
        verification,
      },
    ],
  },
];

describe("RequestDetail page fetch effects", () => {
  const stub = setupFetchStub();

  it("fetches the detail, the effort rollup, and the providers picker, then renders", async () => {
    stub.enqueue("/api/requests/r1", { body: detail() });
    stub.enqueue("/api/requests/r1/effort", { body: { totalMinutes: 130, manualEvents: 2 } });
    stub.enqueue("/api/providers", { body: [] });
    renderWithRouter(<RequestDetail />, { route: "/requests/r1", path: "/requests/:id" });

    expect(await screen.findByRole("heading", { name: "Kitchen renovation" })).toBeTruthy();
    expect(screen.getByText("Effort rollup")).toBeTruthy();
    expect(screen.getByText(/2h 10m/)).toBeTruthy();
    expect(stub.callsTo("/api/requests/r1")).toEqual([
      "/api/requests/r1",
      "/api/requests/r1/effort",
    ]);
    expect(stub.callsTo("/api/providers")).toEqual(["/api/providers"]);
  });

  it("renders the ✓ Licensed and ✓ Registered chips in the comparison card when verification flags are true", async () => {
    stub.enqueue("/api/requests/r1", { body: detail(comparisonGroup({ registeredActive: true, tradeNotification: true })) });
    stub.enqueue("/api/requests/r1/effort", { body: { totalMinutes: 0, manualEvents: 0 } });
    stub.enqueue("/api/providers", { body: [] });
    renderWithRouter(<RequestDetail />, { route: "/requests/r1", path: "/requests/:id" });

    expect(await screen.findByText("Response comparison (by trade)")).toBeTruthy();
    expect(screen.getByTitle("Trade notification valid (MTR/Tarvik)")).toBeTruthy();
    expect(screen.getByText("✓ Licensed")).toBeTruthy();
    expect(screen.getByTitle("Registered & active (Äriregister)")).toBeTruthy();
    expect(screen.getByText("✓ Registered")).toBeTruthy();
    // DOM identity across breakpoints: the comparison grid is grid-cols-1
    // md:grid-cols-2 with static classes — jsdom renders the same DOM at both
    // widths, so one content assertion per surface covers both.
  });

  it("renders no badge chips in the comparison card when both verification flags are false", async () => {
    stub.enqueue("/api/requests/r1", { body: detail(comparisonGroup({ registeredActive: false, tradeNotification: false })) });
    stub.enqueue("/api/requests/r1/effort", { body: { totalMinutes: 0, manualEvents: 0 } });
    stub.enqueue("/api/providers", { body: [] });
    renderWithRouter(<RequestDetail />, { route: "/requests/r1", path: "/requests/:id" });

    expect(await screen.findByText("Response comparison (by trade)")).toBeTruthy();
    expect(screen.queryByText("✓ Licensed")).toBeNull();
    expect(screen.queryByText("✓ Registered")).toBeNull();
    // The provider row itself still renders.
    expect(screen.getByText(/OÜ Katsetaja — invite/)).toBeTruthy();
  });
});
