/**
 * Integration tests for the production backend API wiring.
 *
 * These tests verify that the three finance-related data flows — loading
 * finance metrics, recording a settlement receipt, and submitting a
 * postponement update — target the production endpoint paths under
 * /api/v1/organizer/events/:eventId/... rather than the now-removed local mock
 * routes, and that the UI responds correctly to both success and error
 * responses from those endpoints.
 *
 * The backend is replaced by vi.stubGlobal("fetch", ...) so no live server is
 * needed. Auth-failure (401/403) edge cases are covered here; the network-error
 * fallback is covered by the page-level test in page.test.tsx.
 */
import React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionProvider } from "@/lib/user-session-sync";
import type { EventFinance } from "@/lib/organizer/finance";

// ── Wallet mock ──────────────────────────────────────────────────────────────

vi.mock("@/hooks/useStellarWallet", () => ({
  useStellarWallet: () => ({
    publicKey: "GORGANIZER",
    connect: vi.fn(),
    preload: vi.fn(),
    withdrawRevenue: vi.fn(async () => "TX_HASH_WITHDRAW"),
    withdrawAllTokens: vi.fn(async () => "TX_HASH_ALL"),
    postponeEvent: vi.fn(async () => "TX_HASH_POSTPONE"),
    setRefundChoiceDeadline: vi.fn(async () => "TX_HASH_EXTEND"),
    finalizeEventStart: vi.fn(async () => "TX_HASH_FINALIZE"),
  }),
}));

// ── Routing mock (useParams used by EventFinancePage) ────────────────────────

vi.mock("next/navigation", () => ({
  useParams: () => ({ eventId: "test-event-2025" }),
}));

// ── Shared fixtures ───────────────────────────────────────────────────────────

const BASE_FINANCE: EventFinance = {
  eventId: "test-event-2025",
  eventTitle: "Test Event 2025",
  contractId: "CEVENTCONTRACT",
  status: "completed",
  escrowLocked: false,
  platformFeeBps: 250,
  tokens: [
    {
      tokenAddress: "CUSDCTOKEN",
      code: "USDC",
      decimals: 7,
      gross: "10000000000",
      platformFee: "250000000",
      net: "9750000000",
      withdrawable: "9750000000",
    },
  ],
  tiers: [
    {
      tierId: "tier-ga",
      name: "General Admission",
      unitPrice: "250000000",
      tokenCode: "USDC",
      decimals: 7,
      sold: 40,
      capacity: 100,
      gross: "10000000000",
    },
  ],
  settlement: null,
  postponement: {
    status: "none",
    refundChoiceDeadlineLedger: null,
    currentLedger: 52_000_000,
    originalStartsAt: "2026-10-01T18:00:00.000Z",
    rescheduledStartsAt: null,
    refundsClaimed: 0,
  },
  refreshedAt: "2026-09-01T12:00:00.000Z",
};

const FINANCE_AFTER_SETTLEMENT: EventFinance = {
  ...BASE_FINANCE,
  tokens: [{ ...BASE_FINANCE.tokens[0], withdrawable: "0" }],
  settlement: {
    txHash: "TX_HASH_WITHDRAW",
    withdrawnAt: "2026-09-01T13:00:00.000Z",
    method: "withdraw_revenue",
    destination: "GORGANIZER",
    tokens: [{ amount: "9750000000", decimals: 7, code: "USDC" }],
  },
};

const FINANCE_AFTER_POSTPONEMENT: EventFinance = {
  ...BASE_FINANCE,
  status: "postponed",
  tokens: [{ ...BASE_FINANCE.tokens[0], withdrawable: "0" }],
  postponement: {
    ...BASE_FINANCE.postponement,
    status: "pending_refund_window",
    refundChoiceDeadlineLedger: 52_051_840,
    refundsClaimed: 0,
  },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function stubFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>
) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
      handler(String(input), init)
    )
  );
}

// ── Import after mocks ────────────────────────────────────────────────────────

// eslint-disable-next-line import/first
import EventFinancePage from "@/app/(organizer)/zkorg/events/[eventId]/finance/page";
import { WithdrawRevenueCard } from "../WithdrawRevenueCard";
import { PostponementCard } from "../PostponementCard";

const renderPage = () =>
  render(
    <SessionProvider>
      <EventFinancePage />
    </SessionProvider>
  );

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

// ─────────────────────────────────────────────────────────────────────────────
// 1. Finance metrics — GET /api/v1/organizer/events/:eventId/finance
// ─────────────────────────────────────────────────────────────────────────────

describe("Finance metrics — production backend GET", () => {
  it("fetches from /api/v1/organizer/events/:eventId/finance", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(BASE_FINANCE), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);

    renderPage();

    await screen.findByRole("heading", { name: /Test Event 2025 — Finance/i });

    // The first call must hit the production path, not the removed mock route.
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain("/api/v1/organizer/events/test-event-2025/finance");
    expect(url).not.toContain("/api/organizer/");
  });

  it("renders escrow figures from the backend response", async () => {
    stubFetch(async () => new Response(JSON.stringify(BASE_FINANCE), { status: 200 }));

    renderPage();

    // Gross 1,000 USDC (10 000 000 000 / 10^7), platform fee 25 USDC,
    // net + withdrawable 975 USDC.
    const summary = await screen.findByLabelText("Escrow summary");
    expect(within(summary).getByLabelText(/^Gross revenue: 1,000 USDC$/)).toBeInTheDocument();
    expect(within(summary).getByLabelText(/^Net to organizer: 975 USDC$/)).toBeInTheDocument();
    expect(
      within(summary).getByLabelText(/^Available to withdraw: 975 USDC$/)
    ).toBeInTheDocument();
  });

  it("surfaces a retryable error alert on a backend network failure", async () => {
    stubFetch(async () => new Response("boom", { status: 500 }));

    renderPage();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/couldn't load settlement data/i);
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
  });

  it("retries the backend fetch when the user clicks 'Try again'", async () => {
    const fetchMock = vi.fn(async () => new Response("boom", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    renderPage();
    await screen.findByRole("alert");

    const callsBefore = fetchMock.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: /try again/i }));
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore));
  });

  it("redirects to login on a 401 response from the backend", async () => {
    const locationSpy = vi
      .spyOn(window, "location", "get")
      .mockReturnValue({ ...window.location, href: "" } as Location);
    const setHref = vi.fn();
    Object.defineProperty(locationSpy.getMockImplementation()!(), "href", {
      set: setHref,
      get: () => "",
      configurable: true,
    });

    stubFetch(async () => new Response("Unauthorized", { status: 401 }));

    renderPage();

    await waitFor(() => expect(setHref).toHaveBeenCalledWith("/auth/login"), { timeout: 2000 });

    locationSpy.mockRestore();
  });

  it("redirects to login on a 403 response from the backend", async () => {
    const locationSpy = vi
      .spyOn(window, "location", "get")
      .mockReturnValue({ ...window.location, href: "" } as Location);
    const setHref = vi.fn();
    Object.defineProperty(locationSpy.getMockImplementation()!(), "href", {
      set: setHref,
      get: () => "",
      configurable: true,
    });

    stubFetch(async () => new Response("Forbidden", { status: 403 }));

    renderPage();

    await waitFor(() => expect(setHref).toHaveBeenCalledWith("/auth/login"), { timeout: 2000 });

    locationSpy.mockRestore();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Settlement receipt recording — POST /api/v1/organizer/events/:eventId/finance
// ─────────────────────────────────────────────────────────────────────────────

describe("Settlement receipt — production backend POST", () => {
  function renderWithdrawCard(
    finance: EventFinance = BASE_FINANCE,
    onSettled = vi.fn()
  ) {
    return render(
      <SessionProvider>
        <WithdrawRevenueCard finance={finance} onSettled={onSettled} />
      </SessionProvider>
    );
  }

  it("POSTs the settlement receipt to /api/v1/organizer/events/:eventId/finance", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      // tx-status poll
      if (url.includes("transaction-status") || url.includes("ticket-orders")) {
        return new Response(JSON.stringify({ status: "confirmed" }), { status: 200 });
      }
      // settlement POST
      return new Response(JSON.stringify({ finance: FINANCE_AFTER_SETTLEMENT }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    const onSettled = vi.fn();
    renderWithdrawCard(BASE_FINANCE, onSettled);

    await user.click(screen.getByTestId("withdraw-revenue-button"));

    await waitFor(
      () => {
        const postCalls = fetchMock.mock.calls.filter(
          ([url, init]) => String(url).includes("/api/v1/") && (init as RequestInit)?.method === "POST"
        );
        expect(postCalls.length).toBeGreaterThan(0);
      },
      { timeout: 5000 }
    );

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url).includes("/api/v1/") && (init as RequestInit)?.method === "POST"
    );
    expect(postCall).toBeDefined();
    const [postUrl, postInit] = postCall!;
    expect(String(postUrl)).toContain("/api/v1/organizer/events/test-event-2025/finance");
    expect(String(postUrl)).not.toContain("/api/organizer/");

    const body = JSON.parse((postInit as RequestInit).body as string) as {
      txHash: string;
      method: string;
      destination: string;
    };
    expect(body.txHash).toBe("TX_HASH_WITHDRAW");
    expect(body.method).toBe("withdraw_revenue");
    expect(body.destination).toBe("GORGANIZER");
  });

  it("adopts the updated finance snapshot returned by the backend after settlement", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("transaction-status") || url.includes("ticket-orders")) {
        return new Response(JSON.stringify({ status: "confirmed" }), { status: 200 });
      }
      return new Response(JSON.stringify({ finance: FINANCE_AFTER_SETTLEMENT }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    const onSettled = vi.fn();
    renderWithdrawCard(BASE_FINANCE, onSettled);

    await user.click(screen.getByTestId("withdraw-revenue-button"));

    await waitFor(() => expect(onSettled).toHaveBeenCalledWith(FINANCE_AFTER_SETTLEMENT), {
      timeout: 5000,
    });
  });

  it("surfaces a receipt-reconcile notice when the settlement POST fails", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("transaction-status") || url.includes("ticket-orders")) {
        return new Response(JSON.stringify({ status: "confirmed" }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: "DB error" }), { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderWithdrawCard(BASE_FINANCE);

    await user.click(screen.getByTestId("withdraw-revenue-button"));

    expect(
      await screen.findByText(/couldn't save the receipt/i, {}, { timeout: 5000 })
    ).toBeInTheDocument();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. Postponement updates — POST /api/v1/organizer/events/:eventId/postponement
// ─────────────────────────────────────────────────────────────────────────────

describe("Postponement updates — production backend POST", () => {
  function renderPostponementCard(
    finance: EventFinance = BASE_FINANCE,
    onUpdated = vi.fn()
  ) {
    return render(
      <SessionProvider>
        <PostponementCard finance={finance} onUpdated={onUpdated} />
      </SessionProvider>
    );
  }

  it("POSTs the postponement to /api/v1/organizer/events/:eventId/postponement", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ finance: FINANCE_AFTER_POSTPONEMENT }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderPostponementCard();

    await user.click(screen.getByTestId("initiate-postponement"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    const postCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit)?.method === "POST"
    );
    expect(postCall).toBeDefined();
    const [postUrl, postInit] = postCall!;
    expect(String(postUrl)).toContain(
      "/api/v1/organizer/events/test-event-2025/postponement"
    );
    expect(String(postUrl)).not.toContain("/api/organizer/");

    const body = JSON.parse((postInit as RequestInit).body as string) as {
      action: string;
      refundWindowHours: number;
    };
    expect(body.action).toBe("initiate");
    expect(typeof body.refundWindowHours).toBe("number");
  });

  it("adopts the updated finance snapshot returned by the backend", async () => {
    stubFetch(async () =>
      new Response(JSON.stringify({ finance: FINANCE_AFTER_POSTPONEMENT }), { status: 200 })
    );

    const user = userEvent.setup();
    const onUpdated = vi.fn();
    renderPostponementCard(BASE_FINANCE, onUpdated);

    await user.click(screen.getByTestId("initiate-postponement"));

    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(FINANCE_AFTER_POSTPONEMENT));
  });

  it("POSTs extend_window when a refund window is already open", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({ finance: FINANCE_AFTER_POSTPONEMENT }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderPostponementCard(FINANCE_AFTER_POSTPONEMENT);

    await user.click(screen.getByTestId("extend-refund-window"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    const postCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit)?.method === "POST"
    );
    expect(postCall).toBeDefined();
    const body = JSON.parse(
      (postCall![1] as RequestInit).body as string
    ) as { action: string };
    expect(body.action).toBe("extend_window");
  });

  it("surfaces an error when the postponement POST fails", async () => {
    stubFetch(async () =>
      new Response(JSON.stringify({ error: "Invalid action." }), { status: 400 })
    );

    const user = userEvent.setup();
    renderPostponementCard();

    await user.click(screen.getByTestId("initiate-postponement"));

    expect(await screen.findByText(/Invalid action\./i)).toBeInTheDocument();
  });

  it("does not hit the old /api/organizer/ mock route for postponement", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ finance: FINANCE_AFTER_POSTPONEMENT }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderPostponementCard();
    await user.click(screen.getByTestId("initiate-postponement"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    const oldRouteCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("/api/organizer/")
    );
    expect(oldRouteCalls).toHaveLength(0);
  });
});
