"use client";

import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { cyclesApi } from "@/lib/api/endpoints";
import { useAuthSession } from "@/lib/auth/session";

const STORAGE_KEY = "pmp.active-performance-cycle";

type PerformanceCycle = {
  id: number;
  name?: string | { en?: string; ar?: string };
  performance_year?: number;
  my_roles?: { manager?: boolean; member?: boolean; admin?: boolean };
  is_active?: boolean;
  is_current?: boolean;
  active?: boolean;
  status?: string | { key?: string; label?: string };
  [key: string]: unknown;
};

type CycleOption = { value: number; label: string };

type PerformanceCycleContextValue = {
  cycleId?: number;
  activeCycle?: PerformanceCycle;
  activeCycleLabel?: string;
  options: CycleOption[];
  setCycleId: (id: number) => void;
  cycles: UseQueryResult<PerformanceCycle[]>;
  isReady: boolean;
};

const PerformanceCycleContext = createContext<PerformanceCycleContextValue | null>(null);

function getCycleName(cycle: PerformanceCycle, locale: string) {
  if (typeof cycle.name === "string") return cycle.name;
  return cycle.name?.[locale as "en" | "ar"] || cycle.name?.en || cycle.name?.ar || "";
}

function isActiveCycle(cycle: PerformanceCycle) {
  const status = typeof cycle.status === "object" ? cycle.status?.key : cycle.status;
  return Boolean(cycle.is_active || cycle.is_current || cycle.active || status === "active");
}

function readStoredCycleId(): number | undefined {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const parsed = stored ? Number(stored) : undefined;
    return parsed && Number.isFinite(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function subscribeStoredCycleId(onStoreChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) onStoreChange();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

function writeStoredCycleId(id: number | undefined) {
  try {
    if (id == null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, String(id));
  } catch {
    // Keep the in-memory selection usable when storage is unavailable.
  }
}

export function PerformanceCycleProvider({ children }: { children: React.ReactNode }) {
  const locale = useLocale();
  const { isReady: sessionReady, isAuthenticated } = useAuthSession();
  const cycles = useQuery<PerformanceCycle[]>({
    queryKey: ["cycles"],
    queryFn: cyclesApi.mine,
    enabled: sessionReady && isAuthenticated,
    staleTime: 60_000,
  });
  const storedCycleId = useSyncExternalStore(
    subscribeStoredCycleId,
    readStoredCycleId,
    () => undefined,
  );
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  // null = follow stored value; number = explicit selection in this tab.
  const [overrideCycleId, setOverrideCycleId] = useState<number | null>(null);
  const [seenStoredCycleId, setSeenStoredCycleId] = useState(storedCycleId);

  // Another tab changed storage — drop the local override and follow it.
  if (storedCycleId !== seenStoredCycleId) {
    setSeenStoredCycleId(storedCycleId);
    setOverrideCycleId(null);
  }

  const cycleId = useMemo(() => {
    const candidate = overrideCycleId !== null ? overrideCycleId : storedCycleId;
    if (!cycles.isSuccess) return candidate;
    if (!cycles.data?.length) return undefined;
    const savedCycleExists =
      candidate != null && cycles.data.some((cycle) => Number(cycle.id) === Number(candidate));
    if (savedCycleExists) return Number(candidate);
    const preferredCycle = cycles.data.find(isActiveCycle) || cycles.data[0];
    return preferredCycle ? Number(preferredCycle.id) : undefined;
  }, [cycles.data, cycles.isSuccess, overrideCycleId, storedCycleId]);

  useEffect(() => {
    if (!isClient || !cycles.isSuccess) return;
    writeStoredCycleId(cycleId);
  }, [cycleId, cycles.isSuccess, isClient]);

  const activeCycle = useMemo(
    () => cycles.data?.find((cycle) => Number(cycle.id) === Number(cycleId)),
    [cycles.data, cycleId],
  );
  const activeCycleLabel = activeCycle
    ? [getCycleName(activeCycle, locale), activeCycle.performance_year].filter(Boolean).join(" · ")
    : undefined;
  const options = useMemo(
    () => (cycles.data || []).map((cycle) => ({
      value: Number(cycle.id),
      label: [getCycleName(cycle, locale), cycle.performance_year].filter(Boolean).join(" · "),
    })),
    [cycles.data, locale],
  );

  const value = useMemo<PerformanceCycleContextValue>(() => ({
    cycleId,
    activeCycle,
    activeCycleLabel,
    options,
    setCycleId: (id) => {
      const normalizedId = Number(id);
      if (!Number.isFinite(normalizedId) || normalizedId <= 0) return;
      setOverrideCycleId(normalizedId);
      writeStoredCycleId(normalizedId);
    },
    cycles,
    isReady: isClient && !cycles.isLoading,
  }), [cycleId, activeCycle, activeCycleLabel, options, cycles, isClient]);

  return <PerformanceCycleContext.Provider value={value}>{children}</PerformanceCycleContext.Provider>;
}

export function usePerformanceCycle() {
  const context = useContext(PerformanceCycleContext);
  if (!context) throw new Error("usePerformanceCycle must be used inside PerformanceCycleProvider");
  return context;
}
