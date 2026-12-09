import { RegistryContext } from "@effect/atom-react";
import { executeAtomQuery } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, HostResourcesSnapshot } from "@t3tools/contracts";
import { useContext, useEffect, useState } from "react";

import { serverEnvironment } from "../../state/server";

const SAMPLE_INTERVAL_MS = 5_000;
const HISTORY_LENGTH = 24;

interface MachineResource {
  readonly snapshot: HostResourcesSnapshot | null;
  readonly cpuHistory: readonly number[];
}

export function useMachineResources(environmentIds: readonly EnvironmentId[]) {
  const registry = useContext(RegistryContext);
  const key = environmentIds.join("\n");
  const [resources, setResources] = useState<ReadonlyMap<EnvironmentId, MachineResource>>(
    () => new Map(),
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Collect a short history of host samples while Overview is open.
  useEffect(() => {
    if (!key) return;
    const ids = key.split("\n") as EnvironmentId[];
    const controller = new AbortController();
    let timer: number | undefined;

    const sample = async () => {
      if (!document.hidden) {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(4_500)]);
        const results = await Promise.all(
          ids.map(async (environmentId) => {
            const result = await executeAtomQuery(
              registry,
              serverEnvironment.hostResources({ environmentId, input: {} }),
              { refresh: true, reportFailure: false, signal },
            ).catch(() => null);
            return [environmentId, result?._tag === "Success" ? result.value : null] as const;
          }),
        );
        if (controller.signal.aborted) return;
        setResources(
          (previous) =>
            new Map(
              results.map(([id, snapshot]) => {
                const prior = previous.get(id);
                const history = prior?.cpuHistory ?? [];
                const cpu = snapshot?.cpuUtilization;
                const isFresh = snapshot?.sampledAt !== prior?.snapshot?.sampledAt;
                return [
                  id,
                  {
                    snapshot,
                    cpuHistory:
                      isFresh && cpu != null
                        ? [...history, cpu * 100].slice(-HISTORY_LENGTH)
                        : history,
                  },
                ];
              }),
            ),
        );
      }
      if (!controller.signal.aborted)
        timer = window.setTimeout(() => void sample(), SAMPLE_INTERVAL_MS);
    };
    void sample();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [key, registry]);

  return resources;
}
