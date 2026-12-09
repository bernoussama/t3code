/* oxlint-disable shadcn/no-unknown-classes, t3code/no-untranslated-copy, t3code/no-native-title-tooltip -- Standalone port of the t3code-mods Overview: classes live in overview.css for exact style parity, copy and title tooltips mirror the mod verbatim; i18n/Tailwind/Tooltip conversion is an integration follow-up owned by the parent. */
import { useRef, useState, type CSSProperties, type ReactNode } from "react";

import "./overview.css";

/**
 * Native standalone Overview, ported from the t3code-mods Overview (user.js/style.css).
 * Purely presentational: a data hook supplies every value through props; routing,
 * background, and data fetching stay with the caller. Tab/search/filter/group
 * state is internal, like the mod's.
 */

export type OverviewStatus = "waiting" | "running" | "active" | "settled";
export type OverviewTab = "sessions" | "prs" | "issues" | "worktrees";

export interface OverviewEnvironment {
  readonly id: string;
  readonly label: string;
  /** Dedupes linked environments that share the local machine's name. */
  readonly local?: boolean;
  readonly machineName?: string;
}

export interface OverviewPullRequest {
  readonly number: number;
  readonly url: string;
  readonly repository?: string;
  readonly snapshot?: {
    readonly title?: string | null;
    readonly state?: string | null;
    readonly isDraft?: boolean | null;
    readonly updatedAt?: string | null;
  } | null;
  /** Flat gh-style fields, for snapshots flattened by the data hook. */
  readonly title?: string;
  readonly state?: string;
  readonly isDraft?: boolean;
  readonly updatedAt?: string;
  readonly linkedAt?: string;
}

export interface OverviewIssue {
  readonly key: string;
  readonly displayKey?: string;
  readonly title?: string;
  readonly url: string;
  readonly linkedAt?: string;
}

export interface OverviewThread {
  readonly id: string;
  readonly environmentId: string;
  readonly title: string;
  readonly project?: string | null;
  readonly branch?: string | null;
  readonly machine?: string | null;
  readonly worktreePath?: string | null;
  readonly updatedAt: string;
  // Status inputs, mirroring the mod's overviewStatus(); the hook computes
  // `waiting` from the native pending-approval/runtime-request flags.
  readonly status?: string | null;
  readonly sessionStatus?: string | null;
  readonly activityRunStatus?: string | null;
  readonly backgroundLiveness?: string | null;
  readonly activeRunId?: string | null;
  readonly waiting?: boolean;
  readonly settledAt?: string | null;
  readonly settledOverride?: "settled" | "active" | null;
  readonly pullRequests?: readonly OverviewPullRequest[] | null;
  readonly linkedPullRequest?: OverviewPullRequest | null;
  readonly branchPullRequest?: OverviewPullRequest | null;
  readonly issues?: readonly OverviewIssue[] | null;
}

/** Subset of the native host-resources snapshot (cpuUtilization is 0..1). */
export interface OverviewHostSnapshot {
  readonly cpuUtilization?: number | null;
  readonly availableMemoryBytes?: number;
  readonly totalMemoryBytes?: number;
  /** Native disk totals (root volume), used when `disk` is not supplied. */
  readonly diskFreeBytes?: number | null;
  readonly diskTotalBytes?: number | null;
  readonly disks?: readonly {
    readonly mount: string;
    readonly freeBytes: number;
    readonly totalBytes: number;
  }[];
}

export interface OverviewMachine {
  readonly environmentId: string;
  readonly name: string;
  readonly local?: boolean;
  readonly machineName?: string;
  /** Root-disk usage; null = probed but unavailable, undefined = not probed. */
  readonly disk?: { readonly totalBytes: number; readonly availableBytes: number } | null;
  /** undefined = still collecting, null = collection failed/unavailable. */
  readonly snapshot?: OverviewHostSnapshot | null;
  /** Recent CPU percentages (0..100), oldest first. */
  readonly cpuHistory?: readonly number[];
}

export interface OverviewUsageWindow {
  readonly id?: string;
  readonly kind?: string;
  readonly label: string;
  readonly usedPercent?: number | null;
  readonly resetsAt?: string | null;
  readonly windowDurationMins?: number | null;
}

export interface OverviewUsageLimitAccount {
  readonly name: string;
  readonly driver?: string;
  readonly windows: readonly OverviewUsageWindow[];
}

export interface OverviewUsage {
  readonly tokens: number;
  readonly byProvider?: Readonly<Record<string, number>>;
}

export interface OverviewPrTrendDay {
  readonly date: string;
  readonly count: number;
}

export interface OverviewPrTrend {
  readonly total: number;
  readonly previousTotal: number;
  readonly days: readonly OverviewPrTrendDay[];
}

/** gh-style PR row merged into the Pull requests tab when no environment filter is set. */
export interface OverviewExternalPullRequest {
  readonly url: string;
  readonly title?: string;
  readonly number?: number;
  readonly repo?: string;
  readonly repository?: string;
  readonly updatedAt?: string;
  readonly state?: string;
  readonly isDraft?: boolean;
}

export interface OverviewProps {
  /** null/undefined = still loading. */
  readonly threads?: readonly OverviewThread[] | null;
  readonly environments?: readonly OverviewEnvironment[];
  readonly machines?: readonly OverviewMachine[];
  /** null/undefined = still loading. */
  readonly usageLimits?: readonly OverviewUsageLimitAccount[] | null;
  readonly usage?: OverviewUsage | null;
  readonly prTrend?: OverviewPrTrend | null;
  readonly prTrendLoading?: boolean;
  readonly externalPullRequests?: readonly OverviewExternalPullRequest[];
  /** Defaults to the native `/$environmentId/$threadId` path. */
  readonly threadHref?: (thread: OverviewThread) => string | undefined;
  /** When set, thread links call this instead of navigating. */
  readonly onThreadSelect?: (thread: OverviewThread) => void;
  /** "Open Pull Requests" link; null hides it. Defaults to `/pull-requests`. */
  readonly pullRequestsHref?: string | null;
  /** "Open Issues" link; null hides it. Defaults to `/issues`. */
  readonly issuesHref?: string | null;
  readonly initialTab?: OverviewTab;
  /** Called on Escape (outside the search input). */
  readonly onClose?: () => void;
  readonly className?: string;
}

const GROUPS: readonly { readonly status: OverviewStatus; readonly label: string }[] = [
  { status: "waiting", label: "Waiting for you" },
  { status: "running", label: "Running" },
  { status: "active", label: "Active" },
  { status: "settled", label: "Settled" },
];

const TABS: readonly { readonly id: OverviewTab; readonly label: string }[] = [
  { id: "sessions", label: "Sessions" },
  { id: "prs", label: "Pull requests" },
  { id: "issues", label: "Issues" },
  { id: "worktrees", label: "Worktrees" },
];

type IconName =
  | "overview"
  | "waiting"
  | "running"
  | "active"
  | "settled"
  | "machine"
  | "issue"
  | "worktree"
  | "pr";

const ICON_PATHS: Record<IconName, ReactNode> = {
  overview: <path d="M4 19v-5m5 5V7m6 12V4m5 15V10" />,
  waiting: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5m0 4h.01" />
    </>
  ),
  running: <path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3" />,
  active: <circle cx="12" cy="12" r="7" />,
  settled: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  machine: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 12h.01M11 12h6" />
    </>
  ),
  issue: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="m7 17 10-10m-6 12 8-8" />
    </>
  ),
  worktree: <path d="M3 7h8l2 2h8v10H3z" />,
  pr: (
    <>
      <circle cx="18" cy="18" r="3" />
      <circle cx="6" cy="6" r="3" />
      <path d="M13 6h3a2 2 0 0 1 2 2v7M6 9v12" />
    </>
  ),
};

function Icon({ name }: { readonly name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

/** Same derivation as the mod's overviewStatus(). */
export function overviewThreadStatus(thread: OverviewThread): OverviewStatus {
  const { status, activityRunStatus, sessionStatus, backgroundLiveness } = thread;
  if (thread.waiting || status === "error" || status === "failed" || sessionStatus === "error")
    return "waiting";
  if (
    thread.activeRunId ||
    status === "running" ||
    status === "starting" ||
    status === "queued" ||
    sessionStatus === "running" ||
    sessionStatus === "starting" ||
    activityRunStatus === "running" ||
    activityRunStatus === "starting" ||
    backgroundLiveness === "working"
  ) {
    return "running";
  }
  if (
    thread.settledOverride === "settled" ||
    (thread.settledOverride !== "active" && thread.settledAt)
  ) {
    return "settled";
  }
  return "active";
}

function threadPullRequests(thread: OverviewThread): readonly OverviewPullRequest[] {
  if (thread.pullRequests?.length) return thread.pullRequests;
  return [thread.linkedPullRequest, thread.branchPullRequest].filter(
    (pr): pr is OverviewPullRequest => pr != null,
  );
}

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
function ago(iso: string): string {
  const s = (new Date(iso).getTime() - Date.now()) / 1000;
  for (const [unit, sec] of [
    ["year", 31536000],
    ["month", 2592000],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ] as const) {
    if (Math.abs(s) >= sec) return rtf.format(Math.round(s / sec), unit);
  }
  return "just now";
}

const compact = (n: number) =>
  new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);
const formatGiB = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const gibibytes = (bytes: number) => formatGiB.format(bytes / 2 ** 30);

/** Compact duration until `iso`: "4h 59m", "5d 20h", "37m". */
const until = (iso: string) => {
  const m = Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
};

function webLink(value: string | undefined | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function OverviewTime({ iso }: { readonly iso?: string | null | undefined }) {
  if (!iso) return null;
  return (
    <time dateTime={iso} title={new Date(iso).toLocaleString()}>
      {ago(iso)}
    </time>
  );
}

function CardWrap({
  label,
  labelNote,
  scrollable = false,
  children,
}: {
  readonly label: string;
  readonly labelNote?: ReactNode;
  readonly scrollable?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <section className="t3ov-card-wrap">
      <h2>
        <span>{label}</span>
        {labelNote}
      </h2>
      <div
        className="t3ov-card"
        data-scrollable={scrollable || undefined}
        role={scrollable ? "region" : undefined}
        aria-label={scrollable ? label : undefined}
        tabIndex={scrollable ? 0 : undefined}
      >
        {children}
      </div>
    </section>
  );
}

function NoData({ text }: { readonly text: string }) {
  return <div className="t3ov-muted">{text}</div>;
}

function PrTrendCard({
  trend,
  loading,
}: {
  readonly trend?: OverviewPrTrend | null | undefined;
  readonly loading: boolean;
}) {
  if (!trend) {
    return (
      <CardWrap label="Pull requests">
        <NoData text={loading ? "Loading" : "Merge history unavailable"} />
      </CardWrap>
    );
  }
  const max = Math.max(1, ...trend.days.map((day) => day.count));
  const change =
    trend.previousTotal > 0
      ? Math.round((100 * (trend.total - trend.previousTotal)) / trend.previousTotal)
      : null;
  return (
    <CardWrap label="Pull requests">
      <div className="t3ov-stat">
        <span className="t3ov-big">{trend.total}</span>
        <span className="t3ov-meta">merged in {trend.days.length} days</span>
        {change == null ? null : (
          <span className="t3ov-delta" data-sign={change < 0 ? "-" : "+"}>
            {change > 0 ? "+" : ""}
            {change}%
          </span>
        )}
      </div>
      <div
        className="t3ov-chart"
        role="img"
        aria-label={`Pull requests merged each day: ${trend.days.map((d) => `${d.date}: ${d.count}`).join(", ")}`}
      >
        {trend.days.map(({ date, count }) => (
          <i
            key={date}
            title={`${date} · ${count} merged`}
            data-zero={count === 0}
            style={{ "--height": `${(count / max) * 100}%` } as CSSProperties}
          />
        ))}
      </div>
    </CardWrap>
  );
}

function MachineCpu({ history }: { readonly history: readonly number[] }) {
  const clean = history.filter((cpu) => Number.isFinite(cpu));
  const latest = clean.at(-1);
  if (latest == null) return <span className="t3ov-meta">Sampling CPU…</span>;
  const ceiling = Math.max(20, ...clean);
  const points = clean
    .map((cpu, i) => {
      const x = 1 + (62 * i) / Math.max(1, clean.length - 1);
      return `${x.toFixed(1)},${(18 - (16 * cpu) / ceiling).toFixed(1)}`;
    })
    .join(" ");
  return (
    <div className="t3ov-machine-cpu">
      <svg viewBox="0 0 64 20" role="img" aria-label="Recent CPU usage">
        <title>Recent CPU usage</title>
        <polyline points={points} fill="none" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="t3ov-meta" title="Current CPU usage">
        {Math.round(latest)}%
      </span>
    </div>
  );
}

function machineRamText(snapshot: OverviewHostSnapshot): string | null {
  const { availableMemoryBytes, totalMemoryBytes } = snapshot;
  if (availableMemoryBytes == null || totalMemoryBytes == null || totalMemoryBytes <= 0)
    return null;
  const used = Math.max(0, totalMemoryBytes - availableMemoryBytes);
  return `${gibibytes(used)}/${gibibytes(totalMemoryBytes)} GiB RAM`;
}

/** Returns the disk line, or null when no disk data was supplied at all. */
function machineDiskNode(machine: OverviewMachine): ReactNode {
  const explicit = machine.disk;
  if (explicit === null) {
    return (
      <span className="t3ov-meta" title="Disk usage needs non-interactive SSH to this machine">
        Disk unavailable
      </span>
    );
  }
  let disk = explicit;
  if (!disk && machine.snapshot) {
    const root = machine.snapshot.disks?.find((d) => d.mount === "/");
    if (root) disk = { totalBytes: root.totalBytes, availableBytes: root.freeBytes };
    else if (machine.snapshot.diskTotalBytes != null && machine.snapshot.diskFreeBytes != null) {
      disk = {
        totalBytes: machine.snapshot.diskTotalBytes,
        availableBytes: machine.snapshot.diskFreeBytes,
      };
    }
  }
  if (!disk) return null;
  const used = Math.max(0, disk.totalBytes - disk.availableBytes);
  return (
    <span className="t3ov-meta t3ov-machine-disk" title="Used / total disk (/)">
      {gibibytes(used)}/{gibibytes(disk.totalBytes)} GiB disk
    </span>
  );
}

function machineLine(machine: OverviewMachine) {
  const snapshot = machine.snapshot;
  return (
    <div key={machine.environmentId} className="t3ov-card-line t3ov-machine">
      <Icon name="machine" />
      <span title={machine.name}>{machine.name}</span>
      <div className="t3ov-machine-stats">
        {machineDiskNode(machine)}
        {snapshot ? (
          <>
            <span className="t3ov-meta" title="Used / total RAM">
              {machineRamText(snapshot) ?? "RAM unavailable"}
            </span>
            <MachineCpu history={machine.cpuHistory ?? []} />
          </>
        ) : (
          <span className="t3ov-meta">
            {snapshot === null ? "CPU/RAM unavailable" : "Collecting metrics…"}
          </span>
        )}
      </div>
    </div>
  );
}

function MachinesCard({ machines }: { readonly machines: readonly OverviewMachine[] }) {
  const local = machines.find((m) => m.local);
  const localName = local?.machineName ?? local?.name;
  const visible = machines.filter(
    (m) => m.local || !localName || (m.machineName ?? m.name) !== localName,
  );
  return (
    <CardWrap label="Machines" scrollable={visible.length > 0}>
      {visible.length ? (
        <div className="t3ov-card-list">{visible.map(machineLine)}</div>
      ) : (
        <NoData text="No machines available" />
      )}
    </CardWrap>
  );
}

const isWindowActive = (w: OverviewUsageWindow) => {
  const reset = w.resetsAt ? Date.parse(w.resetsAt) : NaN;
  return (w.usedPercent ?? 0) > 0 && !(reset && reset <= Date.now());
};

// Antigravity returns up to 5 buckets; the card shows Gemini Session + Weekly
// (matching Codex/Claude) plus any other bucket only while actively used.
function selectAntigravityWindows(raw: readonly OverviewUsageWindow[]): OverviewUsageWindow[] {
  const gemini5h = raw.find((w) => w.id === "gemini-5h");
  const geminiWeekly = raw.find((w) => w.id === "gemini-weekly");
  if (!gemini5h && !geminiWeekly) {
    const timed = raw.filter((w) => w.kind === "session" || w.kind === "weekly");
    return timed.length ? [...timed] : raw.slice(0, 2);
  }
  const primary = [gemini5h, geminiWeekly].filter((w): w is OverviewUsageWindow => w != null);
  const others = raw.filter((w) => w !== gemini5h && w !== geminiWeekly && isWindowActive(w));
  const shortLabel = (w: OverviewUsageWindow): string => {
    if (w.id === "gemini-5h") return others.length ? "Gemini · 5h" : "Session";
    if (w.id === "gemini-weekly") return others.length ? "Gemini · Weekly" : "Weekly";
    if (w.id === "3p-5h") return "3P · 5h";
    if (w.id === "3p-weekly") return "3P · Weekly";
    if (w.id?.startsWith("gemini-argon-")) return "Argon · Weekly";
    return w.label;
  };
  const order = (w: OverviewUsageWindow) =>
    w.kind === "session" ? 0 : w.kind === "weekly" ? 1 : 2;
  return [...primary, ...others.sort((a, b) => order(a) - order(b))].map((w) => ({
    ...w,
    label: shortLabel(w),
  }));
}

function UsageWindowBar({ window: w }: { readonly window: OverviewUsageWindow }) {
  const reset = w.resetsAt ? Date.parse(w.resetsAt) : NaN;
  // oxlint-disable-next-line react/purity -- Pace/expiry are inherently relative to the render's clock; props are polled by the caller.
  const now = Date.now();
  const expired = Boolean(reset && reset <= now); // reading predates the reset
  const left = expired ? 100 : Math.max(0, Math.min(100, 100 - (w.usedPercent ?? 0)));
  const pace =
    reset && !expired && w.windowDurationMins
      ? Math.max(0, Math.min(100, (((reset - now) / 60000) * 100) / w.windowDurationMins))
      : null;
  return (
    <div className="t3ov-limit">
      <div className="t3ov-limit-head">
        <span>{w.label}</span>
        <span>
          <b>{Math.round(left)}%</b> left
          {reset && !expired && w.resetsAt ? ` · ${until(w.resetsAt)}` : ""}
        </span>
      </div>
      <div className="t3ov-bar" style={{ "--left": `${left}%` } as CSSProperties}>
        {pace == null ? null : <i style={{ left: `${pace}%` }} />}
      </div>
    </div>
  );
}

const PROVIDER_NAMES: Readonly<Record<string, string>> = {
  claude: "Claude",
  claudeAgent: "Claude",
  codex: "Codex",
  antigravity: "Antigravity",
  pi: "Pi",
  muse: "Muse",
  grok: "Grok",
};

function UsageCard({
  usage,
  limits,
}: {
  readonly usage?: OverviewUsage | null | undefined;
  readonly limits?: readonly OverviewUsageLimitAccount[] | null | undefined;
}) {
  const breakdown = usage?.byProvider
    ? Object.entries(usage.byProvider)
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([p, n]) => `${PROVIDER_NAMES[p] ?? p} ${compact(n)}`)
        .join(" · ")
    : "";
  const tokensNote = usage ? (
    <span
      className="t3ov-head-note"
      title={`${usage.tokens.toLocaleString()} tokens this month${breakdown ? ` (${breakdown})` : ""}`}
    >
      {compact(usage.tokens)} tokens
    </span>
  ) : undefined;

  if (limits == null) {
    return (
      <CardWrap label="Usage" labelNote={tokensNote}>
        <NoData text="Loading" />
      </CardWrap>
    );
  }
  const accounts = limits.filter((a) => a.windows.length > 0);
  if (!accounts.length) {
    return (
      <CardWrap label="Usage" labelNote={tokensNote}>
        <NoData text="No usage limits" />
      </CardWrap>
    );
  }
  return (
    <CardWrap label="Usage" labelNote={tokensNote} scrollable>
      {accounts.map((account) => {
        const windows =
          account.driver === "antigravity"
            ? selectAntigravityWindows(account.windows)
            : account.windows;
        return (
          <div key={account.name} className="t3ov-limits" data-driver={account.driver}>
            <div className="t3ov-limit-provider">{account.name}</div>
            {windows.map((w, i) => (
              <UsageWindowBar key={w.id ?? `${w.label}-${i}`} window={w} />
            ))}
          </div>
        );
      })}
    </CardWrap>
  );
}

interface ExternalEntry {
  readonly url: string;
  readonly title: string;
  readonly meta: string;
  readonly updatedAt?: string | undefined;
  readonly state?: string | undefined;
}

function ExternalRow({
  entry,
  glyph,
}: {
  readonly entry: ExternalEntry;
  readonly glyph: IconName;
}) {
  return (
    <div className="t3ov-row">
      <Icon name={glyph} />
      <a className="t3ov-row-link" href={entry.url} target="_blank" rel="noopener noreferrer">
        <span className="t3ov-title">{entry.title}</span>
        <span className="t3ov-meta">{entry.meta}</span>
      </a>
      {entry.state ? <span className="t3ov-chip">{entry.state.toLowerCase()}</span> : null}
      <OverviewTime iso={entry.updatedAt} />
    </div>
  );
}

export function OverviewNavButton({
  active,
  onClick,
  className,
}: {
  readonly active: boolean;
  readonly onClick: () => void;
  readonly className?: string;
}) {
  return (
    <button
      type="button"
      className={className ? `t3ov-nav ${className}` : "t3ov-nav"}
      aria-label="Overview"
      aria-current={active ? "page" : undefined}
      data-active={String(active)}
      onClick={onClick}
    >
      <Icon name="overview" />
      <span>Overview</span>
    </button>
  );
}

export function Overview(props: OverviewProps) {
  const {
    threads,
    environments = [],
    machines = [],
    usageLimits,
    usage,
    prTrend,
    prTrendLoading = false,
    externalPullRequests = [],
    threadHref,
    onThreadSelect,
    pullRequestsHref,
    issuesHref,
    initialTab = "sessions",
    onClose,
    className,
  } = props;

  const [tab, setTab] = useState<OverviewTab>(initialTab);
  const [query, setQuery] = useState("");
  const [envFilter, setEnvFilter] = useState("");
  const [collapsed, setCollapsed] = useState<ReadonlySet<OverviewStatus>>(
    () => new Set(["settled"]),
  );
  const groupRefs = useRef(new Map<OverviewStatus, HTMLDetailsElement | null>());
  const searchRef = useRef<HTMLInputElement>(null);

  const allThreads = threads ?? [];
  const effectiveFilter = environments.some((env) => env.id === envFilter) ? envFilter : "";
  const envThreads = effectiveFilter
    ? allThreads.filter((t) => t.environmentId === effectiveFilter)
    : allThreads;
  const q = query.trim().toLocaleLowerCase();
  const matches = (...parts: readonly (string | null | undefined)[]) =>
    parts.some((p) => p?.toLocaleLowerCase().includes(q));

  const resolveThreadHref = (thread: OverviewThread) =>
    threadHref?.(thread) ??
    `/${encodeURIComponent(thread.environmentId)}/${encodeURIComponent(thread.id)}`;

  const jumpToGroup = (status: OverviewStatus) => {
    setTab("sessions");
    setEnvFilter("");
    setQuery("");
    setCollapsed((prev) => {
      if (!prev.has(status)) return prev;
      const next = new Set(prev);
      next.delete(status);
      return next;
    });
    requestAnimationFrame(() => {
      groupRefs.current.get(status)?.scrollIntoView({ block: "start" });
    });
  };

  const toggleGroup = (status: OverviewStatus, open: boolean) => {
    if (q) return;
    setCollapsed((prev) => {
      if (prev.has(status) === open) return prev;
      const next = new Set(prev);
      if (open) next.delete(status);
      else next.add(status);
      return next;
    });
  };

  const threadRow = (thread: OverviewThread, status: OverviewStatus) => {
    const meta = [thread.project, thread.branch, thread.machine].filter(Boolean).join(" · ");
    const tags = [
      ...threadPullRequests(thread).map((pr) => ({
        label: `#${pr.number}`,
        title: pr.snapshot?.title ?? pr.repository ?? `#${pr.number}`,
        href: webLink(pr.url),
        icon: "pr" as IconName,
      })),
      ...(thread.issues ?? []).map((issue) => ({
        label: issue.displayKey ?? issue.key,
        title: issue.title ?? issue.displayKey ?? issue.key,
        href: webLink(issue.url),
        icon: "issue" as IconName,
      })),
    ].filter((tag) => tag.href !== null);
    const visibleTags = tags.slice(0, 2);
    const overflowCount = tags.length - visibleTags.length;
    return (
      <div key={`${thread.environmentId}:${thread.id}`} className="t3ov-row" data-status={status}>
        <Icon name={status} />
        <a
          className="t3ov-row-link"
          href={resolveThreadHref(thread)}
          onClick={
            onThreadSelect
              ? (e) => {
                  e.preventDefault();
                  onThreadSelect(thread);
                }
              : undefined
          }
          title={meta || undefined}
        >
          <span className="t3ov-title" title={thread.title}>
            {thread.title}
          </span>
          {meta ? <span className="t3ov-meta">{meta}</span> : null}
        </a>
        <div className="t3ov-tags">
          {visibleTags.map((tag) => (
            <a
              key={`${tag.icon}:${tag.label}:${tag.href}`}
              className="t3ov-chip"
              href={tag.href ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              title={tag.title}
            >
              <Icon name={tag.icon} />
              <span>{tag.label}</span>
            </a>
          ))}
          {overflowCount > 0 ? (
            <span className="t3ov-chip" title={`${overflowCount} more linked items`}>
              +{overflowCount}
            </span>
          ) : null}
        </div>
        <OverviewTime iso={thread.updatedAt} />
      </div>
    );
  };

  let results: ReactNode;
  let emptyText: string;
  let seeAll: { readonly href: string; readonly label: string } | null = null;

  if (tab === "sessions") {
    const filtered = envThreads.filter((t) =>
      matches(
        t.title,
        t.project,
        t.branch,
        t.machine,
        ...threadPullRequests(t).map(
          (pr) => `#${pr.number} ${pr.snapshot?.title ?? pr.title ?? ""}`,
        ),
        ...(t.issues ?? []).map((i) => `${i.displayKey ?? i.key} ${i.title ?? ""}`),
      ),
    );
    const groups = GROUPS.flatMap(({ status, label }) => {
      const group = filtered.filter((t) => overviewThreadStatus(t) === status);
      if (!group.length) return [];
      return [
        <details
          key={status}
          ref={(el) => {
            groupRefs.current.set(status, el);
          }}
          className="t3ov-group"
          data-group={status}
          data-status={status}
          open={q !== "" || !collapsed.has(status)}
          onToggle={(e) => toggleGroup(status, e.currentTarget.open)}
        >
          <summary>
            <Icon name={status} />
            <span>{label}</span>
            <span className="t3ov-meta">{group.length}</span>
          </summary>
          {group.map((t) => threadRow(t, status))}
        </details>,
      ];
    });
    results = groups.length ? groups : null;
    emptyText =
      threads == null ? "Loading sessions" : q ? "No matching results" : "No sessions in this view";
  } else if (tab === "prs" || tab === "issues") {
    const isPr = tab === "prs";
    const entries = new Map<string, ExternalEntry>();
    for (const t of envThreads) {
      const items: readonly {
        readonly url: string;
        readonly key: string;
        readonly title?: string | undefined;
        readonly meta: string;
        readonly updatedAt?: string | undefined;
        readonly state?: string | undefined;
      }[] = isPr
        ? threadPullRequests(t).map((pr) => ({
            url: pr.url,
            key: `#${pr.number}`,
            title: pr.snapshot?.title ?? pr.title,
            meta: pr.repository ?? "",
            updatedAt: pr.snapshot?.updatedAt ?? pr.updatedAt ?? pr.linkedAt,
            state:
              (pr.snapshot?.isDraft ?? pr.isDraft) ? "draft" : (pr.snapshot?.state ?? pr.state),
          }))
        : (t.issues ?? []).map((issue) => ({
            url: issue.url,
            key: issue.displayKey ?? issue.key,
            title: issue.title,
            meta: t.project ?? "",
            updatedAt: issue.linkedAt,
            state: undefined,
          }));
      for (const item of items) {
        const url = webLink(item.url);
        if (!url || entries.has(url)) continue;
        entries.set(url, {
          url,
          title: item.title || item.key,
          meta: [item.key, item.meta].filter(Boolean).join(" · "),
          updatedAt: item.updatedAt,
          state: item.state,
        });
      }
    }
    if (isPr && !effectiveFilter) {
      for (const item of externalPullRequests) {
        const url = webLink(item.url);
        if (!url) continue;
        const key = item.number != null ? `#${item.number}` : "";
        entries.set(url, {
          url,
          title: item.title || key,
          meta: item.repo ?? item.repository ?? "",
          updatedAt: item.updatedAt,
          state: item.isDraft ? "draft" : item.state,
        });
      }
    }
    const rows = [...entries.values()]
      .filter((entry) => matches(entry.title, entry.meta))
      .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
    results = rows.length
      ? rows.map((entry) => (
          <ExternalRow key={entry.url} entry={entry} glyph={isPr ? "pr" : "issue"} />
        ))
      : null;
    emptyText = q
      ? "No matching results"
      : isPr
        ? "No pull requests in this view"
        : "No linked issues in this view";
    const href = isPr ? pullRequestsHref : issuesHref;
    seeAll =
      href === null
        ? null
        : {
            href: href ?? (isPr ? "/pull-requests" : "/issues"),
            label: isPr ? "Open Pull Requests" : "Open Issues",
          };
  } else {
    const unique = new Map<string, OverviewThread>();
    for (const t of envThreads) {
      if (t.worktreePath && matches(t.worktreePath, t.branch, t.project, t.machine)) {
        const key = `${t.environmentId}:${t.worktreePath}`;
        if (!unique.has(key)) unique.set(key, t);
      }
    }
    const rows = [...unique.values()];
    results = rows.length
      ? rows.map((t) => {
          const meta = [t.project, t.machine, t.worktreePath].filter(Boolean).join(" · ");
          const title = t.branch || t.worktreePath?.split(/[\\/]/).filter(Boolean).at(-1) || "";
          return (
            <div key={`${t.environmentId}:${t.worktreePath}:${t.id}`} className="t3ov-row">
              <Icon name="worktree" />
              <a
                className="t3ov-row-link"
                href={resolveThreadHref(t)}
                onClick={
                  onThreadSelect
                    ? (e) => {
                        e.preventDefault();
                        onThreadSelect(t);
                      }
                    : undefined
                }
              >
                <span className="t3ov-title">{title}</span>
                <span className="t3ov-meta" title={t.worktreePath ?? undefined}>
                  {meta}
                </span>
              </a>
              <OverviewTime iso={t.updatedAt} />
            </div>
          );
        })
      : null;
    emptyText = q ? "No matching results" : "No thread worktrees in this view";
  }

  return (
    <section
      className={className ? `t3ov ${className}` : "t3ov"}
      aria-labelledby="t3ov-heading"
      onKeyDown={(e) => {
        if (e.key === "Escape" && onClose && e.target !== searchRef.current) onClose();
      }}
    >
      <div className="t3ov-inner">
        <header className="t3ov-header">
          <h1 id="t3ov-heading" tabIndex={-1} autoFocus>
            Overview
          </h1>
          <div className="t3ov-counts">
            {GROUPS.filter((g) => g.status !== "active").map(({ status }) => {
              const count = allThreads.filter((t) => overviewThreadStatus(t) === status).length;
              return (
                <button
                  key={status}
                  type="button"
                  data-jump={status}
                  data-status={status}
                  disabled={count === 0}
                  onClick={() => jumpToGroup(status)}
                >
                  <Icon name={status} />
                  {count} {status}
                </button>
              );
            })}
          </div>
        </header>

        <div className="t3ov-cards">
          <PrTrendCard trend={prTrend} loading={prTrendLoading} />
          <MachinesCard machines={machines} />
          <UsageCard usage={usage} limits={usageLimits} />
        </div>

        <div className="t3ov-toolbar">
          <div className="t3ov-tabs" role="group" aria-label="Overview views">
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                data-tab={id}
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
              >
                {label}
                {id === "sessions" && threads != null ? (
                  <span>{envThreads.length}</span>
                ) : id === "sessions" ? (
                  <span />
                ) : null}
              </button>
            ))}
          </div>
          <div className="t3ov-filters">
            <input
              ref={searchRef}
              type="search"
              placeholder="Search"
              aria-label="Search Overview"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <span className="t3ov-environment-control">
              <select
                aria-label="Filter by environment"
                value={effectiveFilter}
                onChange={(e) => setEnvFilter(e.target.value)}
              >
                <option value="">All environments</option>
                {environments.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.label}
                  </option>
                ))}
              </select>
            </span>
          </div>
        </div>

        <div className="t3ov-results">
          {results ?? <p className="t3ov-empty">{emptyText}</p>}
          {seeAll ? (
            <a className="t3ov-see-all" href={seeAll.href}>
              {seeAll.label}
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}
