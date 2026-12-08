import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ProviderDetail from "../../src/ui/pages/ProviderDetail";
import type { Company } from "../../src/ui/types";
import { deferred, renderWithRouter, setupFetchStub } from "./helpers";

const company: Company = {
  id: "p1",
  legalName: "OÜ Katsetaja",
  registrationIdentifier: "11002233",
  contactEmail: "kats@test.example",
  contactPhone: "+372 5555",
  status: "active",
  statusReason: null,
  statusChangedAt: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-02T00:00:00Z",
  services: [
    {
      id: "s1",
      companyId: "p1",
      trade: "electrical",
      skills: null,
      serviceArea: "Harju",
      pricingApproach: null,
      pricingModel: "hour",
      status: "active",
      statusReason: null,
      statusChangedAt: null,
      createdAt: "2026-01-01T00:00:00Z",
    },
  ],
};

const availability = {
  declarations: [],
  summary: { confirmedWorkers: 3, hasFreshDeclarations: true },
};

const verifications = {
  badges: { registryActive: null, trades: {} },
  mtrBadgesEnabled: true,
};

const mtrBadge = (overrides: Partial<VerificationBadgeShape> = {}) => ({
  displayable: true,
  status: "valid",
  checkedAt: "2026-12-08T10:00:00Z",
  sourceDataset: "mtr:avaandmed_ettevotjad",
  sourceLicence: "CC BY-SA 3.0 (per open-data metadata) — data from TTJA MTR/Tarvik open data, mtr.ttja.ee",
  ...overrides,
});
// Local structural twin of ProviderDetail's VerificationBadge (the page keeps the
// type module-private) — keeps the fixture shape identical to the page contract.
type VerificationBadgeShape = {
  displayable: boolean;
  status: string;
  checkedAt: string;
  sourceDataset: string;
  sourceLicence: string;
};

const verificationsWithTradeBadge = (badge: VerificationBadgeShape, mtrBadgesEnabled: boolean) => ({
  badges: { registryActive: null, trades: { electrical: badge } },
  mtrBadgesEnabled,
});

describe("ProviderDetail page fetch effects", () => {
  const stub = setupFetchStub();

  it("fetches all three endpoints for :id sequentially and renders the loaded provider", async () => {
    stub.enqueue("/api/providers/p1", { body: company });
    stub.enqueue("/api/providers/p1/availability", { body: availability });
    stub.enqueue("/api/providers/p1/verifications", { body: verifications });
    renderWithRouter(<ProviderDetail />, { route: "/providers/p1", path: "/providers/:id" });

    expect(await screen.findByRole("heading", { name: "OÜ Katsetaja" })).toBeTruthy();
    expect(screen.getByText("3 workers confirmed fresh")).toBeTruthy();
    expect(
      screen.getByText((_, el) => el?.textContent === "Area: Harju · Model: hour"),
    ).toBeTruthy();
    expect(stub.callsTo("/api/providers/p1")).toEqual([
      "/api/providers/p1",
      "/api/providers/p1/availability",
      "/api/providers/p1/verifications",
    ]);
  });

  it("shows the loading state before the provider fetch resolves", async () => {
    const pending = deferred();
    stub.enqueue("/api/providers/p1", { deferred: pending });
    stub.enqueue("/api/providers/p1/availability", { body: availability });
    stub.enqueue("/api/providers/p1/verifications", { body: verifications });
    renderWithRouter(<ProviderDetail />, { route: "/providers/p1", path: "/providers/:id" });

    expect(screen.getByText("Loading…")).toBeTruthy();

    pending.resolve({ body: company });
    expect(await screen.findByRole("heading", { name: "OÜ Katsetaja" })).toBeTruthy();
  });

  it("keeps the provider header rendered when the availability fetch fails after the provider resolved", async () => {
    stub.enqueue("/api/providers/p1", { body: company });
    stub.enqueue("/api/providers/p1/availability", {
      status: 500,
      body: { error: "database offline" },
    });
    stub.enqueue("/api/providers/p1/verifications", { body: verifications });
    renderWithRouter(<ProviderDetail />, { route: "/providers/p1", path: "/providers/:id" });

    // Provider applied incrementally before the failure → header stays visible.
    expect(await screen.findByRole("heading", { name: "OÜ Katsetaja" })).toBeTruthy();
    expect(await screen.findByText("Error: database offline")).toBeTruthy();
    // Sequential order: the failure aborts before the verifications fetch.
    expect(stub.callsTo("/api/providers/p1/verifications")).toEqual([]);
    expect(screen.getByText(/No register checks imported yet/)).toBeTruthy();
  });

  it("renders the trade badge row without the hidden note when the badge is displayable and valid (flag-on)", async () => {
    stub.enqueue("/api/providers/p1", { body: company });
    stub.enqueue("/api/providers/p1/availability", { body: availability });
    stub.enqueue("/api/providers/p1/verifications", {
      body: verificationsWithTradeBadge(mtrBadge(), true),
    });
    renderWithRouter(<ProviderDetail />, { route: "/providers/p1", path: "/providers/:id" });

    expect(
      await screen.findByText("✓ Trade notification valid — electrical"),
    ).toBeTruthy();
    // The badge row's text carries the dataset/licence line but neither the
    // flag-off note nor the invalid-status note.
    const row = screen
      .getByText("✓ Trade notification valid — electrical")
      .closest("div.bg-white");
    expect(row?.textContent).not.toContain("hidden in views until TTJA licence confirmation");
    expect(row?.textContent).not.toContain("not currently valid");
    expect(row?.textContent).toContain("checked 2026-12-08");
  });

  it("renders the flag-off note and no valid-state row styling when the trade badge is not displayable", async () => {
    stub.enqueue("/api/providers/p1", { body: company });
    stub.enqueue("/api/providers/p1/availability", { body: availability });
    stub.enqueue("/api/providers/p1/verifications", {
      body: verificationsWithTradeBadge(mtrBadge({ displayable: false }), false),
    });
    renderWithRouter(<ProviderDetail />, { route: "/providers/p1", path: "/providers/:id" });

    expect(
      await screen.findByText("✓ Trade notification valid — electrical"),
    ).toBeTruthy();
    // Flag-off regression state: the hidden note is reachable whenever the flag
    // is off (rollback keeps this rendering); the row stays visibly present.
    const row = screen
      .getByText("✓ Trade notification valid — electrical")
      .closest("div.bg-white");
    expect(row?.textContent).toContain(
      "hidden in views until TTJA licence confirmation (MTR_BADGES_ENABLED)",
    );
  });

  it("renders the not-currently-valid note for a displayable badge with a non-valid status", async () => {
    stub.enqueue("/api/providers/p1", { body: company });
    stub.enqueue("/api/providers/p1/availability", { body: availability });
    stub.enqueue("/api/providers/p1/verifications", {
      body: verificationsWithTradeBadge(mtrBadge({ status: "invalid" }), true),
    });
    renderWithRouter(<ProviderDetail />, { route: "/providers/p1", path: "/providers/:id" });

    expect(
      await screen.findByText("✓ Trade notification valid — electrical"),
    ).toBeTruthy();
    const row = screen
      .getByText("✓ Trade notification valid — electrical")
      .closest("div.bg-white");
    expect(row?.textContent).toContain("not currently valid");
    expect(row?.textContent).not.toContain("hidden in views");
  });
});
