import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import { observeResize } from "~/lib/observeResize";

import "./custom-home.css";

const T3_PATH =
  "M33.4509 93V47.56H15.5309V37H64.3309V47.56H46.4109V93H33.4509ZM86.7253 93.96C82.832 93.96 78.9653 93.4533 75.1253 92.44C71.2853 91.3733 68.032 89.88 65.3653 87.96L70.4053 78.04C72.5386 79.5867 75.0186 80.8133 77.8453 81.72C80.672 82.6267 83.5253 83.08 86.4053 83.08C89.6586 83.08 92.2186 82.44 94.0853 81.16C95.952 79.88 96.8853 78.12 96.8853 75.88C96.8853 73.7467 96.0586 72.0667 94.4053 70.84C92.752 69.6133 90.0853 69 86.4053 69H80.4853V60.44L96.0853 42.76L97.5253 47.4H68.1653V37H107.365V45.4L91.8453 63.08L85.2853 59.32H89.0453C95.9253 59.32 101.125 60.8667 104.645 63.96C108.165 67.0533 109.925 71.0267 109.925 75.88C109.925 79.0267 109.099 81.9867 107.445 84.76C105.792 87.48 103.259 89.6933 99.8453 91.4C96.432 93.1067 92.0586 93.96 86.7253 93.96Z";

/** Brand row mark: the T3 logo glyph followed by "Code" (the mod's `.t3mod-brand`). */
export function CustomHomeBrand() {
  return (
    <div data-custom-home-brand="" aria-hidden="true">
      <svg viewBox="15.5309 37 94.3941 56.96" fill="currentColor">
        <path d={T3_PATH} />
      </svg>
      {/* oxlint-disable-next-line t3code/no-untranslated-copy -- product wordmark */}
      <span>Code</span>
    </div>
  );
}

interface GlassBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Glass pane behind the composer, measured onto `[data-slot="composer-host"]`.
 * Backdrop blur does not render inside T3's composer tree (see custom-home.css).
 */
export function CustomHomeComposerGlass() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<GlassBox | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures the composer host box to position the glass pane, which React layout does not track
  useLayoutEffect(() => {
    const glass = ref.current;
    const overlay = glass?.parentElement;
    if (!glass || !overlay) return;
    let host: Element | null = null;
    let unobserveHost: (() => void) | null = null;

    const place = () => {
      const nextHost = overlay.querySelector('[data-slot="composer-host"]');
      if (nextHost && nextHost !== host) {
        unobserveHost?.();
        host = nextHost;
        unobserveHost = observeResize(host, place);
      }
      if (!host) return;
      const o = overlay.getBoundingClientRect();
      const h = host.getBoundingClientRect();
      setBox({
        left: h.left - o.left + overlay.scrollLeft,
        top: h.top - o.top + overlay.scrollTop,
        width: h.width,
        height: h.height,
      });
    };
    // The widget row can grow without resizing the host or the overlay.
    const widgets = overlay.querySelector("[data-custom-home-widgets]");
    const unobserveOverlay = observeResize(widgets ? [overlay, widgets] : overlay, place);
    overlay.addEventListener("scroll", place, { passive: true });
    place();

    return () => {
      unobserveOverlay();
      unobserveHost?.();
      overlay.removeEventListener("scroll", place);
    };
  }, []);

  const style: CSSProperties | undefined = box
    ? { left: box.left, top: box.top, width: box.width, height: box.height }
    : { display: "none" };

  return <div ref={ref} aria-hidden="true" data-custom-home-composer-glass="" style={style} />;
}
