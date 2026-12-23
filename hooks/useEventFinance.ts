"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { EventFinance } from "@/lib/organizer/finance";

/** Sales land continuously, so the settlement view re-reads on a short beat. */
const DEFAULT_POLL_MS = 15_000;

export interface UseEventFinanceOptions {
  pollIntervalMs?: number;
  /** Connected organizer wallet address, forwarded as the Bearer token. */
  publicKey?: string | null;
}

export interface UseEventFinanceResult {
  finance: EventFinance | null;
  /** True only for the first load — a background refresh never blanks the UI. */
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  /** Re-reads immediately, e.g. right after a settlement confirms. */
  refresh: () => Promise<void>;
  /** Adopts a snapshot returned by a mutation, skipping a round trip. */
  applyFinance: (finance: EventFinance) => void;
}

/**
 * Streams an event's settlement position from the production backend API.
 *
 * Polls on an interval and pauses while the tab is hidden, so a backgrounded
 * dashboard isn't burning requests. In-flight responses carry the generation
 * they were issued for and are dropped if the event id changed or the hook
 * unmounted, so a slow response can't overwrite a newer one.
 *
 * 401/403 responses redirect to the login page — the organizer's session has
 * expired or they don't own the requested event.
 */
export function useEventFinance(
  eventId: string,
  { pollIntervalMs = DEFAULT_POLL_MS, publicKey }: UseEventFinanceOptions = {}
): UseEventFinanceResult {
  const [finance, setFinance] = useState<EventFinance | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generationRef = useRef(0);
  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    if (inFlightRef.current) return;
    const generation = generationRef.current;

    const controller = new AbortController();
    abortRef.current = controller;
    inFlightRef.current = true;
    setIsRefreshing(true);
    try {
      const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (publicKey) headers["Authorization"] = `Bearer ${publicKey}`;

      const res = await fetch(
        `${baseUrl}/api/v1/organizer/events/${encodeURIComponent(eventId)}/finance`,
        { cache: "no-store", signal: controller.signal, headers }
      );

      // Session expired or organizer doesn't own this event — redirect to login.
      if (res.status === 401 || res.status === 403) {
        if (typeof window !== "undefined") {
          window.location.href = "/auth/login";
        }
        return;
      }

      if (!res.ok) throw new Error(`Couldn't load settlement data (HTTP ${res.status}).`);
      const data = (await res.json()) as EventFinance;

      if (generation !== generationRef.current) return;
      setFinance(data);
      setError(null);
    } catch (err) {
      if (generation !== generationRef.current) return;
      setError(
        err instanceof Error ? err.message : "Couldn't load settlement data. Please try again."
      );
    } finally {
      // Only the current generation may clear these. An aborted request
      // settles *after* the effect has already started the next event's load,
      // so an unguarded reset here would mark that new request as not in
      // flight and let a poll fire a duplicate alongside it.
      if (generation === generationRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
        inFlightRef.current = false;
      }
    }
  }, [eventId, publicKey]);

  useEffect(() => {
    // Invalidate anything in flight for a previous event id, and abort it so
    // its `inFlightRef` guard can't make the new event wait a full poll
    // interval for its first load.
    generationRef.current += 1;
    abortRef.current?.abort();
    inFlightRef.current = false;
    setIsLoading(true);
    setFinance(null);
    void load();

    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      void load();
    }, pollIntervalMs);

    return () => {
      generationRef.current += 1;
      abortRef.current?.abort();
      inFlightRef.current = false;
      clearInterval(timer);
    };
  }, [load, pollIntervalMs]);

  const applyFinance = useCallback((next: EventFinance) => {
    setFinance(next);
    setError(null);
    setIsLoading(false);
  }, []);

  return { finance, isLoading, isRefreshing, error, refresh: load, applyFinance };
}
