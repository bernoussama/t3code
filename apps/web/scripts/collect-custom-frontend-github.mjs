#!/usr/bin/env node
// Refreshes the local GitHub snapshot. Failed sections retain their last good values.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

const HEATMAP_WEEKS = 24;
const DEFAULT_OUT = NodeURL.fileURLToPath(
  new URL("../dist/custom-frontend-github.json", import.meta.url),
);

const dayKey = (d) => d.toISOString().slice(0, 10);
const monthStart = (offset = 0) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + offset, 1);
};

// Runs a command with an argument list (no local shell).
function run(command, args, timeout = 15000) {
  return new Promise((resolve, reject) =>
    NodeChildProcess.execFile(command, args, { timeout }, (err, stdout) =>
      err ? reject(err) : resolve(stdout),
    ),
  );
}
const gh = (args) => run("gh", args);

const mergedCount = async (range) =>
  Number(
    await gh([
      "api",
      "-X",
      "GET",
      "search/issues",
      "-f",
      `q=author:@me type:pr is:merged merged:${range}`,
      "-f",
      "per_page=1",
      "--jq",
      ".total_count",
    ]),
  );

// Your recent PRs and merged counts.
async function collectPullRequests() {
  const thisMonth = dayKey(monthStart());
  const lastMonth = `${dayKey(monthStart(-1))}..${dayKey(new Date(monthStart().getTime() - 86400000))}`;
  const heatmapStart = dayKey(new Date(Date.now() - HEATMAP_WEEKS * 7 * 86400000));
  const [list, merged, mergedPrev, mergedWindow] = await Promise.all([
    gh([
      "search",
      "prs",
      "--author",
      "@me",
      "--sort",
      "updated",
      "--limit",
      "20",
      "--json",
      "title,url,repository,updatedAt,state,isDraft",
    ]),
    mergedCount(`>=${thisMonth}`),
    mergedCount(lastMonth),
    mergedCount(`>=${heatmapStart}`),
  ]);
  const items = JSON.parse(list).map((p) => ({
    title: p.title,
    url: p.url,
    repo: p.repository?.nameWithOwner,
    updatedAt: p.updatedAt,
    state: p.isDraft ? "draft" : p.state,
  }));
  return { items, merged, mergedPrev, mergedWindow };
}

// GitHub's search API returns up to 1,000 results. Only show a chart when the
// full window was returned, since a partial result would undercount merges.
function collectOverviewPrTrend() {
  const dayMs = 86400000;
  const today = Math.floor(Date.now() / dayMs) * dayMs;
  const days = Array.from({ length: 28 }, (_, i) => dayKey(new Date(today - (27 - i) * dayMs)));
  const end = days.at(-1);

  return gh([
    "api",
    "-X",
    "GET",
    "--paginate",
    "search/issues",
    "-f",
    `q=author:@me type:pr is:merged merged:${days[0]}..${end}`,
    "-f",
    "per_page=100",
    "--jq",
    "{total: .total_count, incomplete: .incomplete_results, items: [.items[] | {id, mergedAt: .pull_request.merged_at}]}",
  ]).then((output) => {
    const pages = output
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    const items = pages.flatMap((page) => page.items);
    if (
      pages.some((page) => page.incomplete || page.total !== items.length) ||
      new Set(items.map((item) => item.id)).size !== items.length
    ) {
      throw new Error("GitHub returned an incomplete PR history");
    }
    const counts = new Map(days.map((date) => [date, 0]));
    for (const item of items) {
      const date = item.mergedAt?.slice(0, 10);
      if (!counts.has(date))
        throw new Error("GitHub returned a merge outside the requested window");
      counts.set(date, counts.get(date) + 1);
    }
    const recent = days.slice(14).map((date) => ({ date, count: counts.get(date) }));
    return {
      days: recent,
      total: recent.reduce((sum, day) => sum + day.count, 0),
      previousTotal: days.slice(0, 14).reduce((sum, date) => sum + counts.get(date), 0),
      checkedAt: new Date().toISOString(),
    };
  });
}

// GitHub contribution calendar for the last HEATMAP_WEEKS weeks: { days: { "YYYY-MM-DD": [count, level 0-4] }, total }.
// Levels are GitHub's own quartiles, so the shading matches the profile page.
const LEVELS = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};
async function collectContributions() {
  // One extra week so the grid's first (Monday-aligned) column is covered.
  const from = new Date(Date.now() - (HEATMAP_WEEKS + 1) * 7 * 86400000).toISOString();
  const to = new Date().toISOString();
  const query = `query($from: DateTime!, $to: DateTime!) { viewer { contributionsCollection(from: $from, to: $to) {
    contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } } } } }`;
  const cal = JSON.parse(
    await gh(["api", "graphql", "-f", `query=${query}`, "-f", `from=${from}`, "-f", `to=${to}`]),
  ).data.viewer.contributionsCollection.contributionCalendar;
  const days = {};
  for (const week of cal.weeks)
    for (const d of week.contributionDays)
      days[d.date] = [d.contributionCount, LEVELS[d.contributionLevel] ?? 0];
  return { days, total: cal.totalContributions };
}

// Rebuilds the per-section last-good values from a previous snapshot, so a
// failed refresh can fall back to them (snapshot sections hold the same data:
// prs items live in full under overviewPrs.items, counts under month/activity).
function lastGoodFromSnapshot(snapshot) {
  const lastGood = { prs: null, contributions: null, overviewPrTrend: null };
  if (!snapshot || typeof snapshot !== "object") return lastGood;
  if (snapshot.prs != null) {
    const items = Array.isArray(snapshot.overviewPrs?.items)
      ? snapshot.overviewPrs.items
      : Array.isArray(snapshot.prs.items)
        ? snapshot.prs.items
        : [];
    lastGood.prs = {
      items,
      merged: snapshot.month?.prsMerged ?? null,
      mergedPrev: snapshot.month?.prsMergedPrev ?? null,
      mergedWindow: snapshot.activity?.prsMerged ?? null,
    };
  }
  if (snapshot.activity != null) {
    lastGood.contributions = {
      days: snapshot.activity.days ?? {},
      total: snapshot.activity.contributions ?? null,
    };
  }
  if (snapshot.overviewPrs?.trend != null) lastGood.overviewPrTrend = snapshot.overviewPrs.trend;
  return lastGood;
}

function readSnapshot(file) {
  try {
    return JSON.parse(NodeFS.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

// Write via a temp file in the same directory, then rename, so readers never
// observe a partially written snapshot.
function writeAtomic(file, snapshot) {
  const dir = NodePath.dirname(file);
  NodeFS.mkdirSync(dir, { recursive: true });
  const tmp = NodePath.join(dir, `.${NodePath.basename(file)}.${process.pid}.tmp`);
  try {
    const fd = NodeFS.openSync(tmp, "w");
    try {
      NodeFS.writeFileSync(fd, `${JSON.stringify(snapshot, null, 2)}\n`);
      NodeFS.fsyncSync(fd);
    } finally {
      NodeFS.closeSync(fd);
    }
    NodeFS.renameSync(tmp, file);
  } catch (e) {
    NodeFS.rmSync(tmp, { force: true });
    throw e;
  }
}

const USAGE = `Usage: node collect-custom-frontend-github.mjs [--out <path>]

Collects GitHub PRs, merged-PR monthly stats + daily trend, and the
contribution heatmap via \`gh\`, and writes the snapshot atomically.

  --out <path>   Destination (default: apps/web/dist/custom-frontend-github.json).
                 Also accepted: --output, --destination, -o, or a positional path.
  -h, --help     Show this help.

Exits 1 if any section failed to refresh (last-good values are retained).`;

function parseArgs(argv) {
  let out = DEFAULT_OUT;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const valueFor = (flag) => {
      const value = argv[++i];
      if (value == null) throw new Error(`${flag} requires a path`);
      return value;
    };
    if (arg === "-h" || arg === "--help") return { help: true };
    else if (arg === "--out" || arg === "--output" || arg === "--destination" || arg === "-o")
      out = valueFor(arg);
    else if (arg.startsWith("--out=")) out = arg.slice("--out=".length);
    else if (arg.startsWith("--output=")) out = arg.slice("--output=".length);
    else if (arg.startsWith("--destination=")) out = arg.slice("--destination=".length);
    else if (arg.startsWith("-")) throw new Error(`unknown option: ${arg}`);
    else out = arg;
    if (!out) throw new Error("output path must not be empty");
  }
  return { out: NodePath.resolve(out) };
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`${e.message}\n\n${USAGE}`);
    process.exitCode = 2;
    return;
  }
  if (args.help) {
    console.log(USAGE);
    return;
  }

  const errors = {};
  const lastGood = lastGoodFromSnapshot(readSnapshot(args.out));
  const safe = async (name, fn) => {
    try {
      return (lastGood[name] = await fn());
    } catch (e) {
      errors[name] = String(e?.message ?? e).slice(0, 300);
      return lastGood[name] ?? null;
    }
  };
  const [prs, contributions, overviewPrTrend] = await Promise.all([
    safe("prs", collectPullRequests),
    safe("contributions", collectContributions),
    safe("overviewPrTrend", collectOverviewPrTrend),
  ]);

  const snapshot = {
    generatedAt: new Date().toISOString(),
    prs: prs && { items: prs.items.slice(0, 3), more: Math.max(0, prs.items.length - 3) },
    overviewPrs: (prs || overviewPrTrend) && { items: prs?.items ?? [], trend: overviewPrTrend },
    activity: contributions && {
      weeks: HEATMAP_WEEKS,
      days: contributions.days,
      contributions: contributions.total,
      prsMerged: prs?.mergedWindow ?? null,
    },
    month: {
      prsMerged: prs?.merged ?? null,
      prsMergedPrev: prs?.mergedPrev ?? null,
    },
    errors,
  };

  writeAtomic(args.out, snapshot);

  const status = (name, value) => `${name}: ${errors[name] ? "failed" : value ? "ok" : "empty"}`;
  console.log(
    `wrote ${args.out} (${status("prs", prs)}, ${status("contributions", contributions)}, ${status("overviewPrTrend", overviewPrTrend)})`,
  );
  if (Object.keys(errors).length > 0) process.exitCode = 1;
}

if (
  process.argv[1] &&
  import.meta.url === NodeURL.pathToFileURL(NodePath.resolve(process.argv[1])).href
) {
  await main();
}
