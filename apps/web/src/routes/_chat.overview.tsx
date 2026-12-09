import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  delegatedChildIsWorking,
  type EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";

import { CustomWallpaper } from "../components/custom-home/CustomWallpaper";
import { useCustomDashboardState, useGitHubStats } from "../components/custom-home/dashboardData";
import { Overview, type OverviewThread } from "../components/custom-overview/Overview";
import { useMachineResources } from "../components/custom-overview/useMachineResources";
import { useNavigateToMainApp } from "../components/sidebar/mainAppLocation";
import { SidebarInset } from "../components/ui/sidebar";
import { useServerConfigs, useAllEnvironmentShellsBootstrapped } from "../state/entities";
import { useConnectedEnvironmentIds, usePrimaryEnvironmentId } from "../state/environments";

export const Route = createFileRoute("/_chat/overview")({
  component: OverviewPage,
});

function overviewThread(
  thread: EnvironmentThreadShell,
  project: string | undefined,
  machine: string | undefined,
): OverviewThread {
  return {
    id: thread.id,
    environmentId: thread.environmentId,
    title: thread.title,
    updatedAt: thread.updatedAt,
    project: project ?? null,
    machine: machine ?? null,
    branch: thread.branch,
    worktreePath: thread.worktreePath,
    status: thread.runtime?.status ?? thread.source.status,
    waiting:
      thread.hasPendingApprovals ||
      thread.hasPendingUserInput ||
      thread.pendingSubagentRequest != null ||
      thread.blockedOnThreadWait === true,
    activeRunId: thread.runtime?.activeRunId ?? null,
    backgroundLiveness:
      delegatedChildIsWorking(thread.source) || thread.remoteWorking ? "working" : null,
    settledAt: thread.settledAt,
    settledOverride: thread.settledOverride,
    pullRequests: thread.pullRequests,
    linkedPullRequest: thread.linkedPullRequest ?? null,
    branchPullRequest: thread.branchPullRequest ?? null,
    issues: thread.issues ?? [],
  };
}

function OverviewPage() {
  const { threads, projects, environments, usage, limits } = useCustomDashboardState();
  const connected = useConnectedEnvironmentIds();
  const primary = usePrimaryEnvironmentId();
  const configs = useServerConfigs();
  const loaded = useAllEnvironmentShellsBootstrapped();
  const resources = useMachineResources(connected);
  const github = useGitHubStats();
  const router = useRouter();
  const close = useNavigateToMainApp();
  const projectTitles = new Map(
    projects.map((project) => [`${project.environmentId}:${project.id}`, project.title]),
  );
  const hosts = environments.map(({ environmentId, label }) => ({
    id: environmentId,
    label,
    local: environmentId === primary,
    machineName: configs.get(environmentId)?.hostname || label,
  }));
  const hostsById = new Map(hosts.map((env) => [env.id, env.label]));
  const refs = new Map(threads.map((thread) => [`${thread.environmentId}:${thread.id}`, thread]));

  return (
    <SidebarInset
      data-custom-overview=""
      className="relative isolate h-dvh min-w-0 overflow-hidden"
    >
      <CustomWallpaper />
      <Overview
        className="relative z-10 h-full"
        threads={
          loaded || threads.length > 0
            ? threads.map((thread) =>
                overviewThread(
                  thread,
                  projectTitles.get(`${thread.environmentId}:${thread.projectId}`),
                  hostsById.get(thread.environmentId),
                ),
              )
            : null
        }
        environments={hosts}
        machines={hosts.map((host) => {
          const resource = resources.get(host.id);
          return {
            environmentId: host.id,
            name: host.local ? host.machineName : host.label,
            local: host.local,
            machineName: host.machineName,
            ...(resource
              ? { snapshot: resource.snapshot }
              : connected.includes(host.id)
                ? {}
                : { snapshot: null }),
            cpuHistory: resource?.snapshot ? resource.cpuHistory : [],
          };
        })}
        usage={usage}
        usageLimits={limits}
        prTrend={github?.overviewPrs?.trend ?? null}
        prTrendLoading={github === undefined}
        externalPullRequests={github?.overviewPrs?.items ?? []}
        threadHref={(thread) => {
          const ref = refs.get(`${thread.environmentId}:${thread.id}`);
          return (
            ref &&
            router.history.createHref(
              router.buildLocation({
                to: "/$environmentId/$threadId",
                params: { environmentId: ref.environmentId, threadId: ref.id },
              }).href,
            )
          );
        }}
        onThreadSelect={(thread) => {
          const ref = refs.get(`${thread.environmentId}:${thread.id}`);
          if (ref)
            void router.navigate({
              to: "/$environmentId/$threadId",
              params: { environmentId: ref.environmentId, threadId: ref.id },
            });
        }}
        pullRequestsHref={router.history.createHref("/pull-requests")}
        issuesHref={router.history.createHref("/issues")}
        onClose={() => void close()}
      />
    </SidebarInset>
  );
}
