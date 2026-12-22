import { useGT } from "gt-react";
import { type ReactNode, useState } from "react";

import { observeResize } from "~/lib/observeResize";
import { type Captain, tileRows } from "./captains.logic";
import type { SidebarView } from "./CaptainSidebar";

/** The views as one line of tabs. "All" is the sidebar itself. */
export function SidebarTabs(props: {
  readonly tabs: ReadonlyArray<{
    readonly value: SidebarView;
    readonly label: string;
    readonly count: number;
  }>;
  readonly view: SidebarView;
  readonly onViewChange: (view: SidebarView) => void;
}) {
  const gt = useGT();
  const all = { value: null, label: gt`All`, count: 0 };
  return (
    <nav
      aria-label={gt`Views`}
      className="mt-1 mb-1.5 flex flex-wrap gap-x-3 border-sidebar-border/60 border-b px-2 text-xs"
    >
      {[all, ...props.tabs].map(({ value, label, count }) => (
        <button
          key={value ?? "all"}
          type="button"
          aria-pressed={props.view === value}
          onClick={() => props.onViewChange(value)}
          className="-mb-px flex h-7 cursor-pointer items-center gap-1 border-transparent border-b-2 font-medium text-sidebar-muted-foreground outline-none transition-colors hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:border-sidebar-foreground aria-pressed:text-sidebar-foreground"
        >
          {label}
          {count > 0 ? <span className="tabular-nums opacity-70">{count}</span> : null}
        </button>
      ))}
    </nav>
  );
}

/** Tiles in rows that always fill the sidebar, whatever its width. */
export function TileRows(props: {
  readonly items: ReadonlyArray<Captain>;
  readonly render: (captain: Captain) => ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const measure = (element: HTMLDivElement | null) => {
    if (!element) return;
    setWidth(element.clientWidth);
    return observeResize(element, () => setWidth(element.clientWidth));
  };
  return (
    <div ref={measure} className="flex flex-col gap-1.5 pb-1">
      {tileRows(props.items, width).map((row) => (
        <div key={row[0]!.key} className="flex gap-1.5">
          {row.map(props.render)}
        </div>
      ))}
    </div>
  );
}
