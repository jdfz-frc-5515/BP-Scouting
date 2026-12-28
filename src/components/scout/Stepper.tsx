import { Minus, Plus } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type {
  MatchFieldDescriptor,
  MetricValue,
  PitFieldDescriptor,
} from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Big-button counter with +/-1 and +/-bigStep targets to keep scouts off the keyboard.
export function Stepper({
  label,
  value,
  onChange,
  bigStep = 5,
  className,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  bigStep?: number;
  className?: string;
}) {
  const bump = (d: number) => onChange(Math.max(0, value + d));
  const stepBtnClass =
    "flex h-12 shrink-0 items-center justify-center bg-card text-[15px] font-medium text-foreground tabular-nums transition-[color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-secondary active:bg-accent focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2";

  return (
    <div className={cn("space-y-2", className)}>
      <Label className="text-[13px] font-medium text-foreground">{label}</Label>
      <div className="flex h-12 items-stretch divide-x divide-border overflow-hidden rounded-lg border border-border bg-card">
        <button
          type="button"
          className={cn(stepBtnClass, "w-13 sm:w-14")}
          aria-label={`Decrease ${label} by ${bigStep}`}
          onClick={() => bump(-bigStep)}
        >
          -{bigStep}
        </button>
        <button
          type="button"
          className={cn(stepBtnClass, "w-12")}
          aria-label={`Decrease ${label} by 1`}
          onClick={() => bump(-1)}
        >
          <Minus className="size-4" />
        </button>
        <div className="font-display flex min-w-16 flex-1 items-center justify-center bg-secondary/50 text-[1.25rem] font-semibold text-foreground tabular-nums">
          {value}
        </div>
        <button
          type="button"
          className={cn(stepBtnClass, "w-12")}
          aria-label={`Increase ${label} by 1`}
          onClick={() => bump(1)}
        >
          <Plus className="size-4" />
        </button>
        <button
          type="button"
          className={cn(stepBtnClass, "w-13 sm:w-14")}
          aria-label={`Increase ${label} by ${bigStep}`}
          onClick={() => bump(bigStep)}
        >
          +{bigStep}
        </button>
      </div>
    </div>
  );
}

// One-of-N picker rendered as connected segmented controls (no dropdowns on the field).
export function ChoiceRow<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  className?: string;
}) {
  const wraps = options.length > 4;
  return (
    <div className={cn("space-y-2", className)}>
      <Label className="text-[13px] font-medium text-foreground">{label}</Label>
      <div
        role="group"
        aria-label={label}
        className={cn("bp-segmented flex w-full", wraps && "flex-wrap")}
      >
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              data-active={active}
              aria-pressed={active}
              className={cn(
                "bp-segmented-item min-h-10 px-2 text-[13px]",
                wraps ? "min-w-[5.25rem]" : "min-w-0",
              )}
              onClick={() => onChange(opt.value)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// 1-10 rating as a single connected tactile strip.
export function RatingRow({
  label,
  value,
  onChange,
  className,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label className="text-[13px] font-medium text-foreground">
        {label}:{" "}
        <span className="font-semibold text-primary tabular-nums">{value}</span>
      </Label>
      <div
        role="group"
        aria-label={label}
        className="grid grid-cols-10 divide-x divide-border overflow-hidden rounded-lg border border-border bg-card"
      >
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
          const active = value === n;
          return (
            <button
              key={n}
              type="button"
              aria-pressed={active}
              className={cn(
                "flex h-11 items-center justify-center text-[13px] tabular-nums transition-[color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2",
                active
                  ? "bg-primary font-semibold text-primary-foreground"
                  : "bg-card font-medium text-foreground hover:bg-secondary",
              )}
              onClick={() => onChange(n)}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Config-driven input rendering counter, choice, and boolean descriptors from gameConfig.
export function FieldInput({
  field,
  value,
  onChange,
  className,
}: {
  field: MatchFieldDescriptor | PitFieldDescriptor;
  value: MetricValue | undefined;
  onChange: (next: MetricValue) => void;
  className?: string;
}) {
  const { localize } = useI18n();
  const points = "points" in field ? field.points : undefined;
  const label =
    points !== undefined && points > 0
      ? `${localize(field.label)} (+${points})`
      : localize(field.label);

  if (field.type === "counter") {
    const numVal =
      typeof value === "number" && Number.isFinite(value)
        ? value
        : typeof field.defaultValue === "number"
          ? field.defaultValue
          : 0;
    return (
      <Stepper
        label={label}
        value={numVal}
        bigStep={field.bigStep ?? 5}
        onChange={onChange}
        className={className}
      />
    );
  }

  if (field.type === "choice") {
    const strVal =
      typeof value === "string" ? value : String(field.defaultValue);
    const options = (field.options ?? []).map((opt) => ({
      value: opt.value,
      label:
        opt.points !== undefined && opt.points > 0
          ? `${localize(opt.label)} (+${opt.points})`
          : localize(opt.label),
    }));
    return (
      <ChoiceRow
        label={label}
        options={options}
        value={strVal}
        onChange={onChange}
        className={className}
      />
    );
  }

  const boolVal =
    typeof value === "boolean" ? value : Boolean(field.defaultValue);
  return (
    <label
      className={cn(
        "flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5 transition-[background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-secondary/50",
        className,
      )}
    >
      <span className="text-[15px] font-medium text-foreground">{label}</span>
      <Switch checked={boolVal} onCheckedChange={onChange} />
    </label>
  );
}
