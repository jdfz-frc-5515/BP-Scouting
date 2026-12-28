import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-sm">{label}</Label>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-12 w-12 text-base"
          onClick={() => bump(-bigStep)}
        >
          -{bigStep}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-12 w-12"
          onClick={() => bump(-1)}
        >
          <Minus />
        </Button>
        <div className="flex h-12 min-w-16 flex-1 items-center justify-center rounded-lg border text-2xl font-semibold tabular-nums">
          {value}
        </div>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-12 w-12"
          onClick={() => bump(1)}
        >
          <Plus />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-12 w-12 text-base"
          onClick={() => bump(bigStep)}
        >
          +{bigStep}
        </Button>
      </div>
    </div>
  );
}

// One-of-N picker rendered as big buttons (no dropdowns on the field).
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
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-sm">{label}</Label>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => (
          <Button
            key={opt.value}
            type="button"
            size="lg"
            className="h-11 min-w-fit flex-1 basis-0"
            variant={value === opt.value ? "default" : "outline"}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

// 1-10 rating as tap targets.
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
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-sm">
        {label}: <span className="font-semibold tabular-nums">{value}</span>
      </Label>
      <div className="grid grid-cols-10 gap-1">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <Button
            key={n}
            type="button"
            variant={value === n ? "default" : "outline"}
            className="h-10 px-0 tabular-nums"
            onClick={() => onChange(n)}
          >
            {n}
          </Button>
        ))}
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
        "flex min-h-12 cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5",
        className,
      )}
    >
      <span className="text-sm font-medium">{label}</span>
      <Switch checked={boolVal} onCheckedChange={onChange} />
    </label>
  );
}
