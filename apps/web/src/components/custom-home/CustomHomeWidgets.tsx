/* oxlint-disable shadcn/no-unknown-classes, t3code/no-untranslated-copy, t3code/no-native-title-tooltip -- Standalone port of the t3code-mods home widgets: classes live in custom-home.css for exact style parity, copy and title tooltips mirror the mod verbatim; i18n/Tailwind/Tooltip conversion is an integration follow-up owned by the parent. */
import { useId, type CSSProperties, type ReactNode } from "react";
import { CalendarIcon, ChartColumnIcon, GaugeIcon, HistoryIcon } from "lucide-react";
import { T, useGT } from "gt-react";

import {
  PullRequestGlyph,
  PULL_REQUEST_STATE_PRESENTATION,
  type PullRequestStatePresentation,
} from "../pullRequest/pullRequestIcons";

import type {
  CustomHomeData,
  CustomHomeMonth,
  CustomHomeOnOpenThread,
  CustomHomeRecentItem,
  CustomHomeUsageLimit,
  CustomHomeUsageWindow,
} from "./types";

import "./custom-home.css";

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

/** Compact duration until `iso`: "4h 59m", "5d 20h", "37m". */
function until(iso: string): string {
  const m = Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
}

function Card({
  className,
  icon,
  title,
  children,
  scrollable = false,
}: {
  readonly className: string;
  readonly icon: ReactNode;
  readonly title: ReactNode;
  readonly children: ReactNode;
  readonly scrollable?: boolean;
}) {
  const headingId = useId();
  return (
    <section className={`custom-home-card ${className}`} data-scrollable={scrollable || undefined}>
      <h3 id={scrollable ? headingId : undefined}>
        {icon}
        {title}
      </h3>
      {scrollable ? (
        <div
          className="custom-home-card-body"
          role="region"
          aria-labelledby={headingId}
          tabIndex={0}
        >
          {children}
        </div>
      ) : (
        children
      )}
    </section>
  );
}

function Muted({ children }: { readonly children: ReactNode }) {
  return <div className="custom-home-muted">{children}</div>;
}

function NoData() {
  return (
    <Muted>
      <T>No data</T>
    </Muted>
  );
}

function More({ n }: { readonly n: number }) {
  const gt = useGT();
  return n > 0 ? <div className="custom-home-muted custom-home-more">{gt`${n} more`}</div> : null;
}

function Delta({
  now,
  prev,
}: {
  readonly now: number | null | undefined;
  readonly prev: number | null | undefined;
}) {
  if (now == null || prev == null) return null;
  const d = now - prev;
  return (
    <span className="custom-home-delta" data-sign={d < 0 ? "-" : "+"}>
      {d < 0 ? "−" : "+"}
      {Math.abs(d)}
    </span>
  );
}

interface ActivityCell {
  readonly key: string;
  readonly level: number;
  readonly count: number;
  readonly hidden: boolean;
}

// Grid ends with the current week; rows are Monday..Sunday.
function activityGrid(data: NonNullable<CustomHomeData["activity"]>): {
  readonly cells: readonly ActivityCell[];
  readonly rangeLabel: string;
} {
  const today = new Date();
  const end = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + (6 - ((today.getDay() + 6) % 7)),
  );
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - data.weeks * 7 + 1);
  const cells: ActivityCell[] = [];
  for (let i = 0; i < data.weeks * 7; i++) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
    const [n, level] = data.days[key] ?? [0, 0];
    cells.push({ key, level, count: n, hidden: day > today });
  }
  const month = (d: Date) => d.toLocaleString(undefined, { month: "short" });
  return { cells, rangeLabel: `${month(start)} – ${month(today)}` };
}

function ActivityCard({ data }: { readonly data: CustomHomeData["activity"] }) {
  const gt = useGT();
  if (!data || data.weeks <= 0) {
    return (
      <Card className="custom-home-activity" icon={<CalendarIcon />} title={<T>Activity</T>}>
        <NoData />
      </Card>
    );
  }
  const { cells, rangeLabel } = activityGrid(data);
  const stats = [
    gt`${data.contributions.toLocaleString()} contributions`,
    data.prsMerged != null ? gt`${data.prsMerged} PRs merged` : null,
  ].filter(Boolean);
  return (
    <Card className="custom-home-activity" icon={<CalendarIcon />} title={<T>Activity</T>}>
      <div className="custom-home-heat">
        {cells.map((cell) =>
          cell.hidden ? (
            <i key={cell.key} style={{ visibility: "hidden" }} />
          ) : (
            <i
              key={cell.key}
              data-l={cell.level}
              title={`${cell.key}: ${cell.count} contribution${cell.count === 1 ? "" : "s"}`}
            />
          ),
        )}
      </div>
      <div className="custom-home-heat-foot custom-home-muted">
        <span>{stats.join(" · ")}</span>
        <span>{rangeLabel}</span>
      </div>
    </Card>
  );
}

function RecentRow({
  item,
  meta,
  onOpenThread,
}: {
  readonly item: CustomHomeRecentItem;
  readonly meta: string;
  readonly onOpenThread: CustomHomeOnOpenThread | undefined;
}) {
  const inner = (
    <>
      <div className="custom-home-title">{item.title}</div>
      <div className="custom-home-muted">
        {ago(item.updatedAt)}
        {meta}
      </div>
    </>
  );
  return (
    <li>
      <span className="custom-home-dot" />
      {item.href ? (
        <a href={item.href}>{inner}</a>
      ) : onOpenThread ? (
        <button type="button" onClick={() => onOpenThread(item)}>
          {inner}
        </button>
      ) : (
        <span>{inner}</span>
      )}
    </li>
  );
}

function RecentCard({
  data,
  onOpenThread,
}: {
  readonly data: CustomHomeData["recent"];
  readonly onOpenThread: CustomHomeOnOpenThread | undefined;
}) {
  if (!data) {
    return (
      <Card className="custom-home-recent" icon={<HistoryIcon />} title={<T>Recent sessions</T>}>
        <Muted>
          <T>Loading</T>
        </Muted>
      </Card>
    );
  }
  const items = data.items.slice(0, 3);
  const total = data.total ?? data.items.length;
  return (
    <Card className="custom-home-recent" icon={<HistoryIcon />} title={<T>Recent sessions</T>}>
      {items.length ? (
        <ul className="custom-home-list">
          {items.map((item) => {
            const meta = [
              item.project && item.project !== "No project" ? item.project : null,
              data.environmentId && item.environmentId !== data.environmentId ? item.machine : null,
            ]
              .filter(Boolean)
              .map((s) => ` · ${s}`)
              .join("");
            return (
              <RecentRow
                key={`${item.environmentId}:${item.id}`}
                item={item}
                meta={meta}
                onOpenThread={onOpenThread}
              />
            );
          })}
        </ul>
      ) : (
        <Muted>
          <T>No recent sessions</T>
        </Muted>
      )}
      <More n={total - items.length} />
    </Card>
  );
}

function limitBarModel(w: CustomHomeUsageWindow): {
  readonly left: number;
  readonly pace: number | null;
  readonly resetSuffix: string;
} {
  const reset = w.resetsAt ? Date.parse(w.resetsAt) : Number.NaN;
  const hasReset = Boolean(w.resetsAt) && !Number.isNaN(reset);
  const expired = hasReset && reset <= Date.now(); // reading predates the reset
  const left = expired ? 100 : Math.max(0, Math.min(100, 100 - (w.usedPercent ?? 0)));
  const pace =
    hasReset && !expired && w.windowDurationMins
      ? Math.max(0, Math.min(100, (((reset - Date.now()) / 60000) * 100) / w.windowDurationMins))
      : null;
  return {
    left,
    pace,
    resetSuffix: hasReset && !expired && w.resetsAt ? ` · ${until(w.resetsAt)}` : "",
  };
}

/** One bar per limit window: filled = share left, hatched = share used, white line = even pace. */
function LimitBar({ window: w }: { readonly window: CustomHomeUsageWindow }) {
  const { left, pace, resetSuffix } = limitBarModel(w);
  return (
    <div className="custom-home-limit">
      <div className="custom-home-limit-head">
        <span>{w.label}</span>
        <span>
          <b>{Math.round(left)}%</b>
          {" left"}
          {resetSuffix}
        </span>
      </div>
      <div className="custom-home-bar" style={{ "--left": `${left}%` } as CSSProperties}>
        {pace == null ? null : <i style={{ left: `${pace}%` }} />}
      </div>
    </div>
  );
}

const isWindowActive = (w: CustomHomeUsageWindow) => {
  const reset = w.resetsAt ? Date.parse(w.resetsAt) : Number.NaN;
  return (w.usedPercent ?? 0) > 0 && !(w.resetsAt && !Number.isNaN(reset) && reset <= Date.now());
};

// Antigravity returns up to 5 buckets (Gemini, Claude/GPT 3P, Argon). Keep the compact card readable:
// show Gemini Session + Weekly (matching Codex/Claude), plus any other bucket only when actively used.
function selectAntigravityWindows(
  raw: readonly CustomHomeUsageWindow[],
): readonly CustomHomeUsageWindow[] {
  const gemini5h = raw.find((w) => w.id === "gemini-5h");
  const geminiWeekly = raw.find((w) => w.id === "gemini-weekly");
  const primary = [gemini5h, geminiWeekly].filter(Boolean) as CustomHomeUsageWindow[];
  if (primary.length) {
    const others = raw.filter((w) => w !== gemini5h && w !== geminiWeekly && isWindowActive(w));
    const shortLabel = (w: CustomHomeUsageWindow) => {
      if (w.id === "gemini-5h") return others.length ? "Gemini · 5h" : "Session";
      if (w.id === "gemini-weekly") return others.length ? "Gemini · Weekly" : "Weekly";
      if (w.id === "3p-5h") return "3P · 5h";
      if (w.id === "3p-weekly") return "3P · Weekly";
      if (w.id?.startsWith("gemini-argon-")) return "Argon · Weekly";
      return w.label;
    };
    const order = (w: CustomHomeUsageWindow) =>
      w.kind === "session" ? 0 : w.kind === "weekly" ? 1 : 2;
    return [...primary, ...others.sort((a, b) => order(a) - order(b))].map((w) => ({
      ...w,
      label: shortLabel(w),
    }));
  }
  const timed = raw.filter((w) => w.kind === "session" || w.kind === "weekly");
  return timed.length ? timed : raw.slice(0, 2);
}

const PROVIDER_NAMES: Readonly<Record<string, string>> = {
  claude: "Claude",
  codex: "Codex",
  antigravity: "Antigravity",
  pi: "Pi",
  muse: "Muse",
  grok: "Grok",
};

function UsageCard({ data }: { readonly data: CustomHomeData }) {
  const gt = useGT();
  const u = data.usage;
  const breakdown = u?.byProvider
    ? Object.entries(u.byProvider)
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([p, n]) => `${PROVIDER_NAMES[p] ?? p} ${compact(n)}`)
        .join(" · ")
    : "";
  const tokenTip = u
    ? `${u.tokens.toLocaleString()} tokens this month${breakdown ? ` (${breakdown})` : ""}`
    : "";
  const title = (
    <>
      <T>Usage</T>
      {u ? (
        <span className="custom-home-head-note" title={tokenTip}>
          {gt`${compact(u.tokens)} tokens`}
        </span>
      ) : null}
    </>
  );

  let list: CustomHomeUsageLimit[] | null = data.limits ? [...data.limits] : null;
  const agLimits = data.antigravityLimits;
  if (agLimits?.windows?.length) {
    const agEntry: CustomHomeUsageLimit = {
      ...agLimits,
      windows: selectAntigravityWindows(agLimits.windows),
    };
    if (list === null) list = [];
    const idx = list.findIndex((a) => a.driver === "antigravity");
    const existing = idx >= 0 ? list[idx] : undefined;
    if (!existing) list.push(agEntry);
    else if (agEntry.checkedAt && existing.checkedAt && agEntry.checkedAt > existing.checkedAt)
      list[idx] = agEntry;
  }
  if (!list?.length) {
    return (
      <Card scrollable className="custom-home-usage" icon={<GaugeIcon />} title={title}>
        {data.limits || agLimits ? (
          <Muted>
            <T>No usage limits</T>
          </Muted>
        ) : (
          <Muted>
            <T>Loading</T>
          </Muted>
        )}
      </Card>
    );
  }
  return (
    <Card scrollable className="custom-home-usage" icon={<GaugeIcon />} title={title}>
      {list.map((account) => (
        <div
          key={`${account.driver}:${account.name}`}
          className="custom-home-limits"
          data-driver={account.driver}
        >
          <div className="custom-home-limit-provider">{account.name}</div>
          {account.windows.map((w) => (
            <LimitBar key={`${account.driver}:${w.id ?? w.label}`} window={w} />
          ))}
        </div>
      ))}
    </Card>
  );
}

function PrIcon({ state }: { readonly state: string }) {
  const presentation: PullRequestStatePresentation | undefined = (
    PULL_REQUEST_STATE_PRESENTATION as Readonly<
      Record<string, PullRequestStatePresentation | undefined>
    >
  )[state];
  const Icon = presentation?.Icon ?? PullRequestGlyph.pullRequest;
  return (
    <span className={`custom-home-pr-icon ${presentation?.toneClassName ?? ""}`} data-state={state}>
      <Icon />
    </span>
  );
}

function PrsCard({ data }: { readonly data: CustomHomeData["prs"] }) {
  if (!data) {
    return (
      <Card
        scrollable
        className="custom-home-prs"
        icon={<PrIcon state="open" />}
        title={<T>Pull requests</T>}
      >
        <NoData />
      </Card>
    );
  }
  return (
    <Card
      scrollable
      className="custom-home-prs"
      icon={<PrIcon state="open" />}
      title={<T>Pull requests</T>}
    >
      {data.items.length ? (
        <ul className="custom-home-list">
          {data.items.map((pr) => (
            <li key={pr.url}>
              <PrIcon state={pr.state} />
              <a href={pr.url} target="_blank" rel="noopener noreferrer">
                <div className="custom-home-title">{pr.title}</div>
                <div className="custom-home-muted">
                  {ago(pr.updatedAt)} • {pr.repo}
                </div>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <Muted>
          <T>No pull requests</T>
        </Muted>
      )}
      <More n={data.more ?? 0} />
    </Card>
  );
}

function MonthCard({ data }: { readonly data: CustomHomeData["month"] }) {
  const content = (m: CustomHomeMonth) => (
    <>
      <div className="custom-home-stat" data-kind="sessions">
        <div className="custom-home-muted">
          <T>Sessions</T>
        </div>
        <div className="custom-home-big">
          {m.sessions}
          <Delta now={m.sessions} prev={m.sessionsPrev} />
        </div>
      </div>
      <div className="custom-home-stat" data-kind="prs">
        <div className="custom-home-muted">
          <T>PRs merged</T>
        </div>
        <div className="custom-home-big">
          {m.prsMerged ?? "–"}
          <Delta now={m.prsMerged} prev={m.prsMergedPrev} />
        </div>
      </div>
    </>
  );
  return (
    <Card
      scrollable
      className="custom-home-month"
      icon={<ChartColumnIcon />}
      title={<T>This month</T>}
    >
      {data ? content(data) : <NoData />}
    </Card>
  );
}

/**
 * The five home widgets on the mod's 12-column grid. Missing sections render
 * their empty state so the grid keeps its shape while data loads.
 */
export function CustomHomeWidgets({
  data,
  onOpenThread,
  className,
}: {
  readonly data?: CustomHomeData | null | undefined;
  readonly onOpenThread?: CustomHomeOnOpenThread | undefined;
  readonly className?: string | undefined;
}) {
  const d: CustomHomeData = data ?? {};
  return (
    <div
      data-custom-home-widgets=""
      className={className ? `custom-home-widgets ${className}` : "custom-home-widgets"}
    >
      <ActivityCard data={d.activity} />
      <RecentCard data={d.recent} onOpenThread={onOpenThread} />
      <UsageCard data={d} />
      <PrsCard data={d.prs} />
      <MonthCard data={d.month} />
    </div>
  );
}
