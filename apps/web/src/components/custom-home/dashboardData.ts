import { useAtomValue } from "@effect/atom-react";
import { useRouter } from "@tanstack/react-router";
import { UsageDay } from "@t3tools/contracts";
import { collectLimitAccounts } from "@t3tools/shared/usageLimits";
import { useEffect, useState } from "react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { useEnvironmentIdentities, usePrimaryEnvironmentId } from "../../state/environments";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
import { environmentPresentations } from "../../state/presentation";
import { useUsage } from "../../state/usage";
import type { OverviewExternalPullRequest, OverviewPrTrend } from "../custom-overview/Overview";
import { providerClients } from "../settings/providerDriverMeta";
import type { CustomHomeData } from "./types";

interface GitHubStats {
  readonly activity?: CustomHomeData["activity"];
  readonly prs?: CustomHomeData["prs"];
  readonly overviewPrs?: {
    readonly items: readonly OverviewExternalPullRequest[];
    readonly trend?: OverviewPrTrend | null;
  } | null;
  readonly month?: Pick<NonNullable<CustomHomeData["month"]>, "prsMerged" | "prsMergedPrev">;
}

export function useGitHubStats() {
  const [snapshot, setSnapshot] = useState<GitHubStats | null | undefined>();

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The independent collector can replace the file while the dashboard is open.
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch("/custom-frontend-github.json", {
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]),
        });
        if (!response.ok) throw new Error("GitHub snapshot unavailable");
        const next: GitHubStats = await response.json();
        if (!controller.signal.aborted) setSnapshot(next);
      } catch {
        if (!controller.signal.aborted) setSnapshot((previous) => previous ?? null);
      }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 60_000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, []);

  return snapshot;
}

function localDay(date: Date) {
  return UsageDay.make(
    [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map((part) => String(part).padStart(2, "0"))
      .join("-"),
  );
}

const timeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;

export function useCustomDashboardState() {
  const threads = useVisibleThreadShells().filter(
    (thread) => !thread.archivedAt && !thread.deletedAt && thread.source.createdBy !== "agent",
  );
  const projects = useProjects();
  const environments = useEnvironmentIdentities();
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const now = useNowMinute();
  const today = new Date(`${now}Z`);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const previousMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const sinceDay = localDay(monthStart);
  const untilDay = localDay(today);
  // useUsage retains the input by identity when it receives a new summary.
  const [storedWindow, setStoredWindow] = useState(() => ({ sinceDay, untilDay, timeZone }));
  const usageWindow =
    storedWindow.untilDay === untilDay ? storedWindow : { sinceDay, untilDay, timeZone };
  if (usageWindow !== storedWindow) setStoredWindow(usageWindow);
  const { shown } = useUsage(usageWindow);

  return {
    threads,
    projects,
    environments,
    monthStart: monthStart.toISOString(),
    previousMonthStart: previousMonthStart.toISOString(),
    usage: shown?.environments.some((environment) => environment.summary !== null)
      ? {
          tokens: shown.merged.totalTokens,
          byProvider: Object.fromEntries(
            shown.merged.providers.map(({ provider, totalTokens }) => [provider, totalTokens]),
          ),
        }
      : null,
    limits: collectLimitAccounts(presentations).map((account) => ({
      name: account.displayName ?? providerClients.get(account.driver)?.label ?? account.driver,
      driver: account.driver,
      checkedAt: account.limits.checkedAt,
      windows: account.limits.windows.map((window) => ({
        id: window.id,
        kind: window.kind,
        label: window.label,
        usedPercent: window.usedPercent,
        resetsAt: window.resetsAt ?? null,
        windowDurationMins: window.windowDurationMins ?? null,
      })),
    })),
  };
}

export function useCustomHomeData(): CustomHomeData {
  const { threads, projects, environments, monthStart, previousMonthStart, usage, limits } =
    useCustomDashboardState();
  const github = useGitHubStats();
  const environmentId = usePrimaryEnvironmentId();
  const router = useRouter();
  const projectNames = new Map(
    projects.map((entry) => [`${entry.environmentId}:${entry.id}`, entry.title]),
  );
  const machineNames = new Map(environments.map((entry) => [entry.environmentId, entry.label]));
  const items = threads
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5)
    .map((thread) => ({
      id: thread.id,
      environmentId: thread.environmentId,
      title: thread.title,
      updatedAt: thread.updatedAt,
      project: projectNames.get(`${thread.environmentId}:${thread.projectId}`),
      machine: machineNames.get(thread.environmentId),
      href: router.history.createHref(
        router.buildLocation({
          to: "/$environmentId/$threadId",
          params: { environmentId: thread.environmentId, threadId: thread.id },
        }).href,
      ),
    }));

  return {
    activity: github?.activity,
    prs: github?.prs,
    recent: { items, total: threads.length, environmentId: environmentId ?? undefined },
    usage,
    limits,
    month: {
      sessions: threads.filter((thread) => thread.createdAt >= monthStart).length,
      sessionsPrev: threads.filter(
        (thread) => thread.createdAt >= previousMonthStart && thread.createdAt < monthStart,
      ).length,
      ...github?.month,
    },
  };
}
