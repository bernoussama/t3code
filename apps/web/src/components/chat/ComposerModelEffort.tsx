import {
  buildTraitsTriggerDisplay,
  getDescriptorStringValue,
  isReasoningControl,
  selectableProviderOptionChoices,
  serviceTierSpeed,
} from "@t3tools/client-runtime/model-traits";
import type { ProviderOptionDescriptor, RuntimeMode } from "@t3tools/contracts";
import type { EffortDisplay } from "@t3tools/contracts/settings";
import { getProviderOptionCurrentLabel } from "@t3tools/shared/model";
import { mSource, msg, T, useGT, useMessages } from "gt-react";
import { ChevronUpIcon, WorkflowIcon } from "lucide-react";
import { type ReactNode, use, useRef, useState } from "react";

import type { MessageResolver } from "~/i18n/messages";
import { cn } from "~/lib/utils";
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuTrigger,
} from "../ui/menu";
import type { ComposerControlSize } from "./ComposerControl";
import { ComposerPermissionsSection, type RuntimeModeOption } from "./ComposerFooterControls";
import { composerFloatingLayerProps, focusCheckedPermission } from "./composerEventScope";
import { EffortGlyph, FastBolt, resolveEffortGlyph } from "./EffortGlyph";
import { DockedPickerContext } from "./ProviderModelPicker";
import {
  getTraitsSectionVisibility,
  type TraitsSelectionInput,
  ULTRATHINK_IN_BODY_NOTE,
  useTraitsSelection,
} from "./TraitsPicker";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

type SelectDescriptor = Extract<ProviderOptionDescriptor, { type: "select" }>;
type BooleanDescriptor = Extract<ProviderOptionDescriptor, { type: "boolean" }>;

/** Service tiers, Claude's Fast mode, and Ultracode sit in the footer, not the column. */
function splitSpeed(
  selects: ReadonlyArray<SelectDescriptor>,
  toggles: ReadonlyArray<BooleanDescriptor>,
) {
  const speedSelect = selects.find((descriptor) => descriptor.id === "serviceTier") ?? null;
  const fastToggle = toggles.find((descriptor) => descriptor.id === "fastMode") ?? null;
  const ultracodeToggle = toggles.find((descriptor) => descriptor.id === "ultracode") ?? null;
  return {
    speedSelect,
    fastToggle,
    ultracodeToggle,
    columnSelects: selects.filter((descriptor) => descriptor !== speedSelect),
    columnToggles: toggles.filter(
      (descriptor) => descriptor !== fastToggle && descriptor !== ultracodeToggle,
    ),
  };
}

type ColumnControl =
  | { kind: "select"; descriptor: SelectDescriptor }
  | { kind: "boolean"; descriptor: BooleanDescriptor };

/**
 * The column lists the model's reasoning levels under the header that names it. Other options,
 * such as an agent's session mode, sit below as one row each.
 */
function columnControls(
  selects: ReadonlyArray<SelectDescriptor>,
  toggles: ReadonlyArray<BooleanDescriptor>,
) {
  const { columnSelects, columnToggles } = splitSpeed(selects, toggles);
  const controls: ReadonlyArray<ColumnControl> = [
    ...columnSelects.map((descriptor) => ({ kind: "select" as const, descriptor })),
    ...columnToggles.map((descriptor) => ({ kind: "boolean" as const, descriptor })),
  ];
  const effort = controls.find((control) => isReasoningControl(control.descriptor)) ?? null;
  return { effort, others: controls.filter((control) => control !== effort) };
}

/**
 * What the model trigger shows after the model name: the effort word (or bars, per the
 * Appearance setting), a bolt for Fast, a workflow icon for Ultracode, and other traits such as a
 * context window.
 */
export function describeComposerEffort(
  traits: TraitsSelectionInput | null,
  effortDisplay: EffortDisplay,
  size: ComposerControlSize,
  resolve: MessageResolver = mSource,
): { suffix: ReactNode; detail: string | null } {
  if (!traits) return { suffix: null, detail: null };
  const visibility = getTraitsSectionVisibility({ ...traits, resolve });
  if (!visibility.hasAnyControls) return { suffix: null, detail: null };
  const modelSelection =
    traits.instanceId && traits.model
      ? { instanceId: traits.instanceId, model: traits.model, options: traits.modelOptions ?? [] }
      : null;
  const primary = visibility.primarySelectDescriptor;
  const display = buildTraitsTriggerDisplay(
    {
      descriptors: visibility.descriptors,
      primarySelectDescriptorId: primary?.id ?? null,
      ultrathinkPromptControlled: visibility.ultrathinkPromptControlled,
      modelSelection,
      reportedModelSelection: traits.reportedModelSelection,
    },
    resolve,
  );
  // The same reasoning control the column lists, wherever the agent put it among its options.
  const reasoning =
    columnControls(visibility.selectDescriptors, visibility.booleanDescriptors).effort
      ?.descriptor ?? null;
  const ultrathink = visibility.ultrathinkPromptControlled && reasoning === primary;
  const glyph =
    reasoning?.type === "select"
      ? resolveEffortGlyph(
          reasoning,
          ultrathink
            ? "ultrathink"
            : getDescriptorStringValue(reasoning, modelSelection, traits.reportedModelSelection),
        )
      : null;
  // Workflow levels such as Ultracode always show their name; the setting names every level.
  const word = glyph
    ? (glyph.special ?? (effortDisplay === "label" ? glyph.label : null))
    : !reasoning
      ? null
      : reasoning.type === "boolean"
        ? reasoning.currentValue === true
          ? resolve(msg`${{ option: reasoning.label }} On`)
          : resolve(msg`${{ option: reasoning.label }} Off`)
        : ultrathink
          ? "Ultrathink"
          : (getProviderOptionCurrentLabel(
              reasoning,
              modelSelection,
              traits.reportedModelSelection,
            ) ?? (reasoning.id === "thinking" ? reasoning.label : null));
  // Agent options such as modes live in the picker; the trigger adds only the context window.
  const contextWindow =
    visibility.contextWindowDescriptor &&
    getProviderOptionCurrentLabel(
      visibility.contextWindowDescriptor,
      modelSelection,
      traits.reportedModelSelection,
    );
  if (!word && !glyph && !display.speedIcon && !display.ultracode && !contextWindow)
    return { suffix: null, detail: display.label };
  return {
    detail: display.label,
    suffix: (
      <span
        className={cn(
          "flex shrink-0 items-center gap-1.5 text-muted-foreground group-hover/model-trigger:text-foreground group-data-pressed/model-trigger:text-foreground group-data-popup-open/model-trigger:text-foreground",
          // A word space after the model name: the regular trigger's gap is wider than one.
          size === "sm" && "-ms-0.5",
        )}
      >
        {word ? (
          <span data-composer-control-label className="max-w-24 truncate">
            {word}
          </span>
        ) : glyph ? (
          <EffortGlyph count={glyph.count} filled={glyph.filled} size={size} />
        ) : null}
        {display.speedIcon ? <FastBolt ultra={display.speedIcon === "ultrafast"} /> : null}
        {display.ultracode ? (
          <WorkflowIcon aria-hidden="true" data-composer-control-icon className="size-3" />
        ) : null}
        {contextWindow ? (
          <span
            // A label, so icon-only footers drop it; compacted rows drop it before the model.
            data-composer-control-label
            data-composer-secondary-trait
            className="max-w-24 truncate text-xs"
          >
            {contextWindow}
          </span>
        ) : null}
      </span>
    ),
  };
}

const COLUMN_LABEL = "px-2 pt-1.5 pb-1 font-medium text-muted-foreground text-xs";

type SliderStop = {
  id: string;
  label: string;
  description?: string | undefined;
  isDefault?: boolean | undefined;
};

// The thumb's center sits this far inside the track's ends, so the end stops clear the rounding.
const SLIDER_INSET_PX = 14;
const THUMB_PX = 22;

/** Where stop `index` of `count` sits along the track, as a CSS length. */
function stopPosition(index: number, count: number) {
  if (count < 2) return "50%";
  return `calc(${SLIDER_INSET_PX}px + (100% - ${SLIDER_INSET_PX * 2}px) * ${index / (count - 1)})`;
}

/**
 * The levels as stops on one track, low to high. Left and Right pick the next stop, like a radio
 * group; the track fills up to the thumb on the picked stop.
 */
function EffortSlider(props: {
  label: string;
  stops: ReadonlyArray<SliderStop>;
  value: string | null;
  disabled?: boolean;
  onPick: (id: string) => void;
}) {
  const gt = useGT();
  const { stops } = props;
  const index = stops.findIndex((stop) => stop.id === props.value);
  const count = stops.length;
  // Each stop's hit area spans the gap to its neighbours.
  const hitWidth = count < 2 ? "100%" : `calc((100% - ${SLIDER_INSET_PX * 2}px) / ${count - 1})`;
  const pick = (next: number) => {
    const stop = stops[Math.min(count - 1, Math.max(0, next))];
    if (!stop || props.disabled) return;
    if (stop.id !== props.value) props.onPick(stop.id);
    // Focus follows the pick, so arrows keep moving from the new stop.
    window.requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>(
          `[data-effort-slider] [data-effort-stop="${CSS.escape(stop.id)}"]`,
        )
        ?.focus({ preventScroll: true });
    });
  };
  return (
    <div
      role="radiogroup"
      aria-label={props.label}
      data-effort-slider
      className={cn("px-3 pt-0.5 pb-3", props.disabled && "opacity-64")}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : null;
        const jump = event.key === "Home" ? 0 : event.key === "End" ? count - 1 : null;
        if (step === null && jump === null) return;
        event.preventDefault();
        event.stopPropagation();
        pick(jump ?? Math.max(0, index) + step!);
      }}
    >
      <div className="relative h-7 rounded-full bg-foreground/5 ring-1 ring-border/70 ring-inset">
        {index >= 0 ? (
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-primary/30 to-primary/10 dark:from-primary/20 dark:to-primary/5 transition-[width] duration-200 ease-out"
            style={{ width: `calc(${stopPosition(index, count)} + ${THUMB_PX / 2 + 3}px)` }}
          />
        ) : null}
        {stops.map((stop, stopIndex) =>
          stopIndex === index ? null : (
            <span
              key={stop.id}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 size-[3px] -translate-1/2 rounded-full bg-muted-foreground/70"
              style={{ left: stopPosition(stopIndex, count) }}
            />
          ),
        )}
        {index >= 0 ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 z-10 -translate-1/2 rounded-full bg-white shadow-sm ring-1 ring-black/10 transition-[left] duration-200 ease-out"
            style={{ left: stopPosition(index, count), width: THUMB_PX, height: THUMB_PX }}
          />
        ) : null}
        {stops.map((stop, stopIndex) => {
          const selected = stopIndex === index;
          const button = (
            <button
              key={stop.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={
                stop.isDefault
                  ? `${stop.label}, ${gt({ context: "marks the default option" })`Default`}`
                  : stop.label
              }
              disabled={props.disabled}
              data-effort-stop={stop.id}
              // focusEffort lands on the checked level after a model pick.
              data-effort-level={stop.label}
              tabIndex={selected || (index < 0 && stopIndex === 0) ? 0 : -1}
              className="absolute inset-y-0 z-20 -translate-x-1/2 cursor-pointer rounded-full outline-none ring-ring focus-visible:ring-2 focus-visible:ring-inset disabled:cursor-not-allowed"
              style={{ left: stopPosition(stopIndex, count), width: hitWidth }}
              onClick={() => pick(stopIndex)}
            />
          );
          return stop.description ? (
            <SharedTooltipTrigger
              key={stop.id}
              render={button}
              label={stop.description}
              side="top"
              className="max-w-56"
            />
          ) : (
            button
          );
        })}
      </div>
      <div className="relative mt-2 h-4" aria-hidden="true">
        {stops.map((stop, stopIndex) => (
          <button
            key={stop.id}
            type="button"
            tabIndex={-1}
            disabled={props.disabled}
            onClick={() => pick(stopIndex)}
            className={cn(
              "absolute top-0 -translate-x-1/2 cursor-pointer whitespace-nowrap text-xs leading-4 disabled:cursor-not-allowed",
              stopIndex === index
                ? "font-semibold text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
            style={{ left: stopPosition(stopIndex, count) }}
          >
            {stop.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The next reasoning level after the current one, wrapping from the highest to the lowest. */
type EffortLevel = { id: string; label: string };

/** The reasoning levels low to high, with a writer for each. ACP agents may list them high to low. */
function effortLevels(
  traits: TraitsSelection,
  control: ColumnControl,
  resolve: ReturnType<typeof useGT>,
): { levels: ReadonlyArray<EffortLevel>; current: number; pick: (id: string) => void } {
  if (control.kind === "boolean") {
    return {
      levels: [
        { id: "off", label: resolve`${{ option: control.descriptor.label }} Off` },
        { id: "on", label: resolve`${{ option: control.descriptor.label }} On` },
      ],
      current: control.descriptor.currentValue === true ? 1 : 0,
      pick: (id) => traits.changeBoolean(control.descriptor.id, id === "on"),
    };
  }
  const descriptor = control.descriptor;
  const choices = selectableProviderOptionChoices(descriptor);
  const lastId = choices.at(-1)?.id;
  const levels = lastId === "off" || lastId === "none" ? choices.toReversed() : choices;
  return {
    levels,
    current: levels.findIndex((level) => level.id === traits.selectValue(descriptor)),
    pick: (id) => traits.changeSelect(descriptor, id),
  };
}

const ROW_BAR_MIN_PX = 6;
const ROW_BAR_MAX_PX = 18;

/**
 * A model row's effort: the level's name and one bar per level, rising low to high. Hovering a
 * bar previews that level in the name; clicking it sets the level. On a row that is not
 * selected, `onSelectModel` picks the model first.
 */
export function ModelRowEffort(props: {
  traits: TraitsSelectionInput;
  onSelectModel?: (() => void) | undefined;
}) {
  const gt = useGT();
  const traits = useTraitsSelection(props.traits);
  const [hovered, setHovered] = useState<number | null>(null);
  const { effort } = columnControls(traits.selectDescriptors, traits.booleanDescriptors);
  if (!effort || traits.modelIsUnavailable) return null;
  const locked =
    effort.descriptor.id === traits.primarySelectDescriptor?.id && traits.ultrathinkInBodyText;
  const { levels, current, pick } = effortLevels(traits, effort, gt);
  const shown = hovered ?? current;
  const label = levels[shown]?.label ?? effort.descriptor.label;
  const count = levels.length;
  return (
    <div
      role="radiogroup"
      aria-label={effort.descriptor.label}
      data-model-row-effort
      className="flex h-6 items-center gap-2 rounded-md px-2 text-muted-foreground text-xs hover:text-foreground"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      onPointerLeave={() => setHovered(null)}
    >
      <span className="w-16 truncate text-right">{label}</span>
      <span className="flex h-full items-center">
        {levels.map((level, index) => {
          const height =
            count < 2
              ? ROW_BAR_MAX_PX
              : ROW_BAR_MIN_PX + ((ROW_BAR_MAX_PX - ROW_BAR_MIN_PX) * index) / (count - 1);
          return (
            <button
              key={level.id}
              type="button"
              role="radio"
              aria-checked={index === current}
              aria-label={level.label}
              disabled={locked}
              // Rows move with Up and Down, so the bars are for the pointer only.
              tabIndex={-1}
              data-effort-bar={level.id}
              className="flex h-full w-3 cursor-pointer items-center justify-center disabled:cursor-default"
              onPointerEnter={() => !locked && setHovered(index)}
              onClick={() => {
                props.onSelectModel?.();
                if (index !== current) pick(level.id);
              }}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "w-1.5 rounded-full transition-colors",
                  index === hovered
                    ? "bg-primary"
                    : index <= shown
                      ? "bg-current"
                      : "bg-current opacity-25",
                )}
                style={{ height }}
              />
            </button>
          );
        })}
      </span>
    </div>
  );
}

function EffortLevels(props: { traits: TraitsSelectionInput }) {
  const traits = useTraitsSelection(props.traits);
  const { effort } = columnControls(traits.selectDescriptors, traits.booleanDescriptors);
  if (traits.modelIsUnavailable) {
    return (
      <div className="px-1 pb-1.5">
        {traits.descriptors.map((descriptor) => {
          const value = traits.currentLabel(descriptor);
          return value ? (
            <div key={descriptor.id}>
              <div className={COLUMN_LABEL}>{descriptor.label}</div>
              <div className="px-2 pb-1.5 text-muted-foreground/80 text-xs">{value}</div>
            </div>
          ) : null;
        })}
      </div>
    );
  }
  if (!effort) return <NoEffortRow />;
  // Ultrathink in the prompt locks the levels.
  const locked =
    effort.descriptor.id === traits.primarySelectDescriptor?.id && traits.ultrathinkInBodyText;
  return <EffortRows control={effort} traits={traits} locked={locked} />;
}

type TraitsSelection = ReturnType<typeof useTraitsSelection>;

function EffortRows(props: { control: ColumnControl; traits: TraitsSelection; locked: boolean }) {
  const gt = useGT();
  const messages = useMessages();
  const { control, traits, locked } = props;
  if (control.kind === "boolean") {
    return (
      <EffortSlider
        label={control.descriptor.label}
        stops={[
          { id: "off", label: gt({ context: "option state" })`Off` },
          { id: "on", label: gt({ context: "option state" })`On` },
        ]}
        value={control.descriptor.currentValue === true ? "on" : "off"}
        onPick={(id) => traits.changeBoolean(control.descriptor.id, id === "on")}
      />
    );
  }
  return (
    <>
      {locked ? (
        <div className="px-3 pb-1.5 text-muted-foreground/80 text-xs">
          {messages(ULTRATHINK_IN_BODY_NOTE)}
        </div>
      ) : null}
      <EffortSlider
        label={control.descriptor.label}
        stops={selectableProviderOptionChoices(control.descriptor)}
        value={traits.selectValue(control.descriptor)}
        disabled={locked}
        onPick={(id) => traits.changeSelect(control.descriptor, id)}
      />
    </>
  );
}

const FOOTER_CHIP =
  "flex h-7 cursor-pointer items-center gap-1.5 rounded-lg bg-input/40 px-2.5 text-muted-foreground text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-checked:bg-input/80 data-checked:text-foreground data-popup-open:text-foreground";

/**
 * One select besides reasoning, such as an agent's session mode, as a footer chip that names the
 * option and opens its choices above the footer.
 */
function OptionMenuChip(props: { descriptor: SelectDescriptor; traits: TraitsSelection }) {
  const gt = useGT();
  const { descriptor, traits } = props;
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const choices = selectableProviderOptionChoices(descriptor);
  const value = traits.selectValue(descriptor);
  const currentChoice = choices.find((choice) => choice.id === value);
  const current = currentChoice?.label ?? "";
  return (
    <Menu
      open={open}
      // A modal menu would cover the picker, so the next click there would only close it.
      modal={false}
      onOpenChange={setOpen}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) return;
        const checked = popupRef.current?.querySelector<HTMLElement>(
          '[role="menuitemradio"][aria-checked="true"]',
        );
        checked?.focus({ preventScroll: true });
        checked?.scrollIntoView({ block: "nearest" });
      }}
    >
      <MenuTrigger
        render={
          <SharedTooltipTrigger
            render={
              <button
                ref={triggerRef}
                type="button"
                aria-label={`${descriptor.label}: ${current}`}
                // A choice other than the default stands out, since the chip names only the option.
                data-checked={(currentChoice && !currentChoice.isDefault) || undefined}
                className={cn(FOOTER_CHIP, "max-w-40")}
              />
            }
            label={`${descriptor.label}: ${current}`}
          />
        }
      >
        <span className="truncate">{descriptor.label}</span>
        <ChevronUpIcon aria-hidden="true" className="size-3 shrink-0" />
      </MenuTrigger>
      <MenuPopup
        ref={popupRef}
        side="top"
        align="start"
        sideOffset={6}
        className="max-w-72"
        data-model-picker-option-menu
        {...composerFloatingLayerProps}
        onBlur={(event) => {
          // Base UI skips focus-out dismissal when a shortcut moves focus programmatically.
          // Check the positioner, not the popup, so Tab through its focus guards still works.
          const container = event.currentTarget.parentElement ?? event.currentTarget;
          if (
            event.relatedTarget instanceof Node &&
            !container.contains(event.relatedTarget) &&
            !triggerRef.current?.contains(event.relatedTarget)
          ) {
            setOpen(false);
          }
        }}
      >
        <MenuRadioGroup
          aria-label={descriptor.label}
          value={value}
          onValueChange={(next: string) => {
            if (next !== value) traits.changeSelect(descriptor, next);
          }}
        >
          {choices.map((choice) => (
            <MenuRadioItem key={choice.id} value={choice.id} closeOnClick>
              <span className="flex items-center gap-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span dir="auto" className="truncate">
                    {choice.label}
                  </span>
                  {choice.description ? (
                    <span dir="auto" className="line-clamp-2 text-muted-foreground text-xs">
                      {choice.description}
                    </span>
                  ) : null}
                </span>
                {choice.isDefault ? (
                  <span className="text-muted-foreground/70 text-xs">
                    {gt({ context: "marks the default option" })`Default`}
                  </span>
                ) : null}
                <MenuRadioItemIndicator />
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

/** A two-state option toggles in place; a menu would add a click for nothing. */
function OptionToggleChip(props: { descriptor: BooleanDescriptor; traits: TraitsSelection }) {
  const { descriptor, traits } = props;
  const on = descriptor.currentValue === true;
  return (
    <button
      type="button"
      aria-pressed={on}
      data-checked={on || undefined}
      className={FOOTER_CHIP}
      onClick={() => traits.changeBoolean(descriptor.id, !on)}
    >
      {descriptor.label}
    </button>
  );
}

/** The model's options besides reasoning and speed, as footer chips. */
function OptionChips(props: { traits: TraitsSelectionInput }) {
  const traits = useTraitsSelection(props.traits);
  if (traits.modelIsUnavailable) return null;
  const { others } = columnControls(traits.selectDescriptors, traits.booleanDescriptors);
  return others.map((control) =>
    control.kind === "boolean" ? (
      <OptionToggleChip
        key={control.descriptor.id}
        descriptor={control.descriptor}
        traits={traits}
      />
    ) : (
      <OptionMenuChip key={control.descriptor.id} descriptor={control.descriptor} traits={traits} />
    ),
  );
}

function NoEffortRow() {
  return (
    <div className="flex h-8 items-center px-3 pb-2 text-muted-foreground text-sm">
      <T>No effort levels</T>
    </div>
  );
}

/** The model picker's effort section: the selected model's name over its reasoning levels. */
export function ComposerEffortColumn(props: { traits: TraitsSelectionInput | null }) {
  const picker = use(DockedPickerContext);
  return (
    <>
      <div className="flex shrink-0 items-center gap-2 px-3 pt-3 pb-2 text-sm">
        {picker.modelIcon}
        <span className="min-w-0 truncate text-muted-foreground">{picker.modelLabel}</span>
      </div>
      {props.traits ? <EffortLevels traits={props.traits} /> : <NoEffortRow />}
    </>
  );
}

const FOOTER_SEGMENT =
  "flex h-6 cursor-pointer items-center justify-center gap-1 px-2 text-muted-foreground text-xs outline-none first:rounded-l-md last:rounded-r-md hover:text-foreground data-checked:bg-input/72 data-checked:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset forced-colors:data-checked:outline-2 forced-colors:data-checked:outline-solid forced-colors:data-checked:-outline-offset-2 forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-dashed forced-colors:focus-visible:-outline-offset-2 forced-colors:data-checked:focus-visible:outline-4 forced-colors:data-checked:focus-visible:outline-double forced-colors:data-checked:focus-visible:-outline-offset-4";

function SpeedSegment(props: {
  checked: boolean;
  label: string;
  speed: "fast" | "ultrafast" | null;
  description?: string | undefined;
  onPick: () => void;
}) {
  const { speed } = props;
  const buttonProps = {
    type: "button",
    role: "radio",
    "aria-checked": props.checked,
    "data-checked": props.checked || undefined,
    className: FOOTER_SEGMENT,
    onClick: props.onPick,
  } as const;
  const content = (
    <>
      {speed ? <FastBolt ultra={speed === "ultrafast"} /> : null}
      {props.label}
    </>
  );
  if (!props.description) return <button {...buttonProps}>{content}</button>;
  return (
    <SharedTooltipTrigger render={<button {...buttonProps} />} label={props.description}>
      {content}
    </SharedTooltipTrigger>
  );
}

function SpeedControl(props: { traits: TraitsSelectionInput }) {
  const gt = useGT();
  const traits = useTraitsSelection(props.traits);
  const { speedSelect, fastToggle } = splitSpeed(
    traits.selectDescriptors,
    traits.booleanDescriptors,
  );
  if (traits.modelIsUnavailable || (!speedSelect && !fastToggle)) return null;
  // Two speeds, a default and a faster one, read best as one Fast toggle.
  const speedChoices = speedSelect ? selectableProviderOptionChoices(speedSelect) : [];
  const fastChoice =
    speedChoices.length === 2 ? speedChoices.find((choice) => !choice.isDefault) : undefined;
  const standardChoice = speedChoices.find((choice) => choice.isDefault);
  if (fastToggle || (speedSelect && fastChoice && standardChoice)) {
    const on = fastToggle
      ? fastToggle.currentValue === true
      : traits.selectValue(speedSelect!) === fastChoice!.id;
    const label = fastChoice?.label ?? gt({ context: "response speed" })`Fast`;
    const button = (
      <button
        type="button"
        aria-pressed={on}
        data-checked={on || undefined}
        className={FOOTER_CHIP}
        onClick={() =>
          fastToggle
            ? traits.changeBoolean(fastToggle.id, !on)
            : traits.changeSelect(speedSelect!, on ? standardChoice!.id : fastChoice!.id)
        }
      >
        <FastBolt
          ultra={fastChoice !== undefined && serviceTierSpeed(fastChoice) === "ultrafast"}
        />
        {label}
      </button>
    );
    return fastChoice?.description ? (
      <SharedTooltipTrigger render={button} label={fastChoice.description} />
    ) : (
      button
    );
  }
  if (!speedSelect) return null;
  // Three or more speeds keep one segment each.
  return (
    <div
      role="radiogroup"
      aria-label={speedSelect.label}
      className="flex rounded-lg bg-input/40 p-0.5"
    >
      {speedChoices.map((option) => (
        <SpeedSegment
          key={option.id}
          checked={option.id === traits.selectValue(speedSelect)}
          speed={serviceTierSpeed(option)}
          label={option.label}
          description={option.description}
          onPick={() => traits.changeSelect(speedSelect, option.id)}
        />
      ))}
    </div>
  );
}

function UltracodeControl(props: { traits: TraitsSelectionInput }) {
  const traits = useTraitsSelection(props.traits);
  const { ultracodeToggle } = splitSpeed(traits.selectDescriptors, traits.booleanDescriptors);
  if (traits.modelIsUnavailable || !ultracodeToggle) return null;
  const on = ultracodeToggle.currentValue === true;
  return (
    <button
      type="button"
      aria-pressed={on}
      data-checked={on || undefined}
      className={FOOTER_CHIP}
      onClick={() => traits.changeBoolean(ultracodeToggle.id, !on)}
    >
      <WorkflowIcon aria-hidden="true" className="size-3" />
      {ultracodeToggle.label}
    </button>
  );
}

/** Permissions change rarely, so the footer names the mode and nests the choice in a menu. */
function PermissionsMenu(props: {
  runtimeMode: RuntimeMode;
  options: ReadonlyArray<RuntimeModeOption>;
  onChange: (mode: RuntimeMode) => void;
}) {
  const gt = useGT();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const current = props.options.find((option) => option.mode === props.runtimeMode);
  if (!current) return null;
  const CurrentIcon = current.icon;
  return (
    <Menu
      open={menuOpen}
      onOpenChange={setMenuOpen}
      onOpenChangeComplete={(open) => {
        if (open) focusCheckedPermission(triggerRef.current);
      }}
    >
      <MenuTrigger
        render={
          <button
            ref={triggerRef}
            type="button"
            data-composer-permissions-trigger
            aria-label={gt`Permissions: ${{ mode: current.label }}`}
            className="ms-auto flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-muted-foreground text-xs outline-none hover:bg-foreground/[0.09] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-popup-open:bg-foreground/[0.09] data-popup-open:text-foreground"
          />
        }
      >
        <CurrentIcon aria-hidden="true" className="size-3.5" />
        {current.label}
        <ChevronUpIcon aria-hidden="true" className="size-3" />
      </MenuTrigger>
      <MenuPopup
        side="top"
        align="end"
        {...composerFloatingLayerProps}
        onBlur={(event) => {
          // Base UI skips focus-out dismissal when focus returns to the pre-open trigger.
          if (
            event.relatedTarget instanceof Node &&
            !event.currentTarget.contains(event.relatedTarget) &&
            !triggerRef.current?.contains(event.relatedTarget)
          ) {
            setMenuOpen(false);
          }
        }}
        onKeyDown={(event) => {
          const modified = event.shiftKey || event.altKey || event.ctrlKey || event.metaKey;
          if (event.key !== "Tab" || modified) return;
          // Tab past the last footer item hits the popover's guard and focuses its trigger.
          event.preventDefault();
          setMenuOpen(false);
          triggerRef.current?.focus();
        }}
      >
        <ComposerPermissionsSection
          runtimeMode={props.runtimeMode}
          runtimeModeOptions={props.options}
          onRuntimeModeChange={props.onChange}
        />
      </MenuPopup>
    </Menu>
  );
}

/** The model picker's footer: speed stays one click away, permissions sit one menu deeper. */
export function ComposerPickerFooter(props: {
  traits: TraitsSelectionInput | null;
  runtimeMode: RuntimeMode;
  runtimeModeOptions: ReadonlyArray<RuntimeModeOption>;
  onRuntimeModeChange: (mode: RuntimeMode) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border/70 bg-muted/40 px-3 py-2">
      {props.traits ? <SpeedControl traits={props.traits} /> : null}
      {props.traits ? <UltracodeControl traits={props.traits} /> : null}
      {props.traits ? <OptionChips traits={props.traits} /> : null}
      <PermissionsMenu
        runtimeMode={props.runtimeMode}
        options={props.runtimeModeOptions}
        onChange={props.onRuntimeModeChange}
      />
    </div>
  );
}
