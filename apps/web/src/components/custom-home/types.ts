/** Data contract for the custom New Thread widgets (the mod's `__t3modData` shapes). */

/** One day of the activity heatmap: `[contributionCount, githubLevel(0-4)]`. */
export type CustomHomeActivityDay = readonly [count: number, level: number];

export interface CustomHomeActivity {
  /** Number of week columns in the grid. */
  readonly weeks: number;
  /** `"YYYY-MM-DD" -> [count, level]` in local time. */
  readonly days: Readonly<Record<string, CustomHomeActivityDay>>;
  readonly contributions: number;
  readonly prsMerged?: number | null | undefined;
}

export interface CustomHomeRecentItem {
  readonly id: string;
  readonly environmentId: string;
  readonly title: string;
  readonly project?: string | null | undefined;
  /** Machine/environment label shown only when it differs from the current environment. */
  readonly machine?: string | null | undefined;
  /** ISO timestamp; rendered as relative time. */
  readonly updatedAt: string;
  /** Optional link target. When absent (and no `onOpenThread`), the row is inert text. */
  readonly href?: string | undefined;
}

export interface CustomHomeRecent {
  readonly items: readonly CustomHomeRecentItem[];
  /** Total session count across environments, for the "+N more" footer. */
  readonly total?: number | undefined;
  /** The environment the home belongs to; items from elsewhere show their machine label. */
  readonly environmentId?: string | undefined;
}

export interface CustomHomeUsageWindow {
  readonly id?: string | undefined;
  readonly label: string;
  readonly kind?: string | undefined;
  /** 0-100 share of the window already used. */
  readonly usedPercent?: number | null | undefined;
  readonly resetsAt?: string | null | undefined;
  readonly windowDurationMins?: number | null | undefined;
}

export interface CustomHomeUsageLimit {
  readonly name: string;
  readonly driver: string;
  readonly checkedAt?: string | undefined;
  readonly windows: readonly CustomHomeUsageWindow[];
}

export interface CustomHomeUsage {
  /** Tokens used this month, shown compactly in the card header. */
  readonly tokens: number;
  readonly byProvider?: Readonly<Record<string, number>> | undefined;
}

export interface CustomHomePullRequest {
  readonly title: string;
  readonly url: string;
  readonly repo: string;
  /** ISO timestamp; rendered as relative time. */
  readonly updatedAt: string;
  /** GitHub-style state: "open" | "merged" | "draft" | "closed" (drives the icon color). */
  readonly state: string;
}

export interface CustomHomePrs {
  readonly items: readonly CustomHomePullRequest[];
  readonly more?: number | undefined;
}

export interface CustomHomeMonth {
  readonly sessions: number;
  readonly sessionsPrev?: number | null | undefined;
  readonly prsMerged?: number | null | undefined;
  readonly prsMergedPrev?: number | null | undefined;
}

export interface CustomHomeData {
  readonly activity?: CustomHomeActivity | null | undefined;
  readonly recent?: CustomHomeRecent | null | undefined;
  readonly usage?: CustomHomeUsage | null | undefined;
  /** Provider rate limits per signed-in account (the mod's `limits`). */
  readonly limits?: readonly CustomHomeUsageLimit[] | null | undefined;
  /**
   * Antigravity limits from an external probe, merged into `limits` when newer
   * (the mod's `agLimits`). The adapter may instead fold this into `limits`.
   */
  readonly antigravityLimits?: CustomHomeUsageLimit | null | undefined;
  readonly prs?: CustomHomePrs | null | undefined;
  readonly month?: CustomHomeMonth | null | undefined;
}

/** Opens a recent session. Supplied by the parent; `href` on the item wins when present. */
export type CustomHomeOnOpenThread = (item: CustomHomeRecentItem) => void;
