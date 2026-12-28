import { AlertTriangle, Ban, Check, Info } from "lucide-react";
import { useMemo, useState } from "react";
import {
  DEFAULT_PARTNER_WEIGHTS,
  predictMatch,
  rankPartnersForCaptain,
  type PartnerWeights,
  type TeamStats,
} from "../../../convex/lib/analytics";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { TEAM_NUMBER } from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type RankerTeam = {
  number: number;
  nickname: string;
  tier: string | null;
  stats: TeamStats;
  tbaRank?: number;
  epaTotal?: number;
  epaAuto?: number;
  epaTeleop?: number;
  epaEndgame?: number;
};

type PartnerRankerPanelProps = {
  teams: readonly RankerTeam[];
  captainTeamNumber: number;
  onCaptainChange: (teamNumber: number) => void;
  excludedTeamNumbers: readonly number[];
  isAdmin: boolean;
  activeSlotLabel: string | null;
  onPickTeam?: (teamNumber: number) => void;
  onToggleDeclined?: (teamNumber: number) => void;
  busyTeam?: number | null;
  priorK?: number;
};

const PRESETS: {
  id: string;
  en: string;
  zh: string;
  weights: PartnerWeights;
}[] = [
  {
    id: "balanced",
    en: "Balanced",
    zh: "均衡",
    weights: DEFAULT_PARTNER_WEIGHTS,
  },
  {
    id: "offense",
    en: "Offense",
    zh: "进攻",
    weights: {
      auto: 0.25,
      teleop: 0.4,
      endgame: 0.1,
      consistency: 0.1,
      defense: 0,
      synergy: 0.15,
    },
  },
  {
    id: "endgame",
    en: "Endgame",
    zh: "终局",
    weights: {
      auto: 0.1,
      teleop: 0.15,
      endgame: 0.45,
      consistency: 0.15,
      defense: 0,
      synergy: 0.15,
    },
  },
  {
    id: "defense",
    en: "Defense",
    zh: "防守",
    weights: {
      auto: 0.05,
      teleop: 0.1,
      endgame: 0.15,
      consistency: 0.2,
      defense: 0.4,
      synergy: 0.1,
    },
  },
];

const WEIGHT_KEYS: { key: keyof PartnerWeights; en: string; zh: string }[] = [
  { key: "auto", en: "Auto", zh: "自动" },
  { key: "teleop", en: "Teleop", zh: "手动" },
  { key: "endgame", en: "Endgame", zh: "终局" },
  { key: "consistency", en: "Consistency", zh: "稳定性" },
  { key: "defense", en: "Defense", zh: "防守" },
  { key: "synergy", en: "Synergy", zh: "互补度" },
];

function tierTextClass(tier: string | null): string {
  switch (tier?.toLowerCase()) {
    case "tier 1":
      return "font-semibold text-amber-800 dark:text-bp-gold";
    case "tier 2":
      return "font-medium text-primary";
    case "dnp":
      return "font-medium text-destructive";
    default:
      return "text-muted-foreground";
  }
}

function normValue(values: readonly number[], v: number): number {
  if (values.length === 0) return 0.5;
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return 0.5;
  return Math.min(1, Math.max(0, (v - min) / (max - min)));
}

export function PartnerRankerPanel({
  teams,
  captainTeamNumber,
  onCaptainChange,
  excludedTeamNumbers,
  isAdmin,
  activeSlotLabel,
  onPickTeam,
  onToggleDeclined,
  busyTeam = null,
  priorK = 3,
}: PartnerRankerPanelProps) {
  const { tr } = useI18n();
  const [weights, setWeights] = useState<PartnerWeights>(
    DEFAULT_PARTNER_WEIGHTS,
  );
  const [hideDnp, setHideDnp] = useState(true);
  const [showWeights, setShowWeights] = useState(false);

  const teamMap = useMemo(() => {
    const map = new Map<number, RankerTeam>();
    for (const t of teams) map.set(t.number, t);
    return map;
  }, [teams]);

  const rankerInputs = useMemo(
    () =>
      teams.map((t) => ({
        teamNumber: t.number,
        nickname: t.nickname,
        stats: t.stats,
        epaTotal: t.epaTotal,
        epaAuto: t.epaAuto,
        epaTeleop: t.epaTeleop,
        epaEndgame: t.epaEndgame,
        tier: t.tier,
      })),
    [teams],
  );

  const ranked = useMemo(
    () =>
      rankPartnersForCaptain({
        teams: rankerInputs,
        captainTeamNumber,
        weights,
        excludedTeamNumbers,
        hideDnp,
        priorK,
      }),
    [
      rankerInputs,
      captainTeamNumber,
      weights,
      excludedTeamNumbers,
      hideDnp,
      priorK,
    ],
  );

  // Reuse predictMatch's blendRobot output to mirror captain phase gaps exactly.
  const captainProfile = useMemo(() => {
    if (rankerInputs.length === 0) return null;
    const allProj = predictMatch({ red: rankerInputs, blue: [], priorK }).red
      .robots;
    const capProj = allProj.find((r) => r.teamNumber === captainTeamNumber);
    if (!capProj) return null;
    const zAuto = normValue(
      allProj.map((p) => p.auto),
      capProj.auto,
    );
    const zTeleop = normValue(
      allProj.map((p) => p.teleop),
      capProj.teleop,
    );
    const zEndgame = normValue(
      allProj.map((p) => p.endgame),
      capProj.endgame,
    );
    const rawGaps = {
      auto: Math.max(0, 1 - zAuto),
      teleop: Math.max(0, 1 - zTeleop),
      endgame: Math.max(0, 1 - zEndgame),
    };
    const gapSum = rawGaps.auto + rawGaps.teleop + rawGaps.endgame;
    const gaps =
      gapSum > 0
        ? {
            auto: rawGaps.auto / gapSum,
            teleop: rawGaps.teleop / gapSum,
            endgame: rawGaps.endgame / gapSum,
          }
        : { auto: 1 / 3, teleop: 1 / 3, endgame: 1 / 3 };
    const topGapKey = (["auto", "teleop", "endgame"] as const).reduce(
      (best, key) => (gaps[key] > gaps[best] ? key : best),
      "auto",
    );
    return { proj: capProj, zAuto, zTeleop, zEndgame, gaps, topGapKey };
  }, [rankerInputs, captainTeamNumber, priorK]);

  const translateReason = (reason: string): string => {
    if (reason === "Complements auto")
      return tr("Complements auto", "互补自动");
    if (reason === "Complements teleop")
      return tr("Complements teleop", "互补手动");
    if (reason === "Complements endgame")
      return tr("Complements endgame", "互补终局");
    if (reason === "Reliable climb") return tr("Reliable climb", "爬升稳定");
    if (reason === "Consistent") return tr("Consistent", "发挥稳定");
    if (reason === "Defense option") return tr("Defense option", "防守选项");
    const bdMatch = /^Breakdown risk \(-([\d.]+) pts\)$/.exec(reason);
    if (bdMatch) {
      return tr(reason, `故障风险 (-${bdMatch[1]} 分)`);
    }
    return reason;
  };

  const captainTeam = teamMap.get(captainTeamNumber);
  const has5515 = teamMap.has(TEAM_NUMBER);
  const isCaptainAvailable =
    captainTeam !== undefined &&
    !excludedTeamNumbers.includes(captainTeamNumber);

  const activePresetId = PRESETS.find((p) =>
    WEIGHT_KEYS.every(
      (k) => Math.abs(p.weights[k.key] - weights[k.key]) < 0.001,
    ),
  )?.id;

  const phaseName = (key: "auto" | "teleop" | "endgame") => {
    if (key === "auto") return tr("Auto", "自动");
    if (key === "teleop") return tr("Teleop", "手动");
    return tr("Endgame", "终局");
  };

  return (
    <section
      aria-label={tr("Captain partner ranker", "队长搭档评分")}
      className="space-y-4 lg:border-l lg:border-border lg:pl-6"
    >
      <div className="flex items-baseline justify-between gap-2 border-b border-border pb-3">
        <h2 className="bp-section-title text-foreground">
          {tr("Captain partner ranker", "队长搭档评分")}
        </h2>
        <span className="text-[13px] text-muted-foreground tabular-nums">
          {ranked.length} {tr("available", "可选")}
        </span>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-44 flex-1">
            <Select
              value={String(captainTeamNumber)}
              onValueChange={(val) => {
                const num = Number(val);
                if (Number.isFinite(num) && num > 0) onCaptainChange(num);
              }}
            >
              <SelectTrigger className="w-full text-[13px]">
                <SelectValue>
                  {captainTeam
                    ? `${captainTeam.number} · ${captainTeam.nickname}`
                    : `${captainTeamNumber}`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {teams.map((t) => (
                  <SelectItem key={t.number} value={String(t.number)}>
                    {t.number} · {t.nickname}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {has5515 && (
            <Button
              type="button"
              size="sm"
              variant={captainTeamNumber === TEAM_NUMBER ? "default" : "outline"}
              className={cn(
                "text-[13px] tabular-nums",
                captainTeamNumber === TEAM_NUMBER &&
                  "bg-bp-gold font-semibold text-bp-navy hover:bg-bp-gold/90",
              )}
              onClick={() => onCaptainChange(TEAM_NUMBER)}
            >
              5515
            </Button>
          )}
        </div>

        {isAdmin && activeSlotLabel && onPickTeam && isCaptainAvailable && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busyTeam === captainTeamNumber}
            className={cn(
              "w-full justify-center text-[13px] tabular-nums",
              captainTeamNumber === TEAM_NUMBER &&
                "border-bp-gold bg-bp-gold/12 font-semibold text-amber-900 hover:bg-bp-gold/20 dark:text-bp-gold",
            )}
            onClick={() => onPickTeam(captainTeamNumber)}
          >
            <Check className="size-4" />
            {tr(
              `Pick ${captainTeamNumber} for ${activeSlotLabel}`,
              `选择 ${captainTeamNumber} 填入 ${activeSlotLabel}`,
            )}
          </Button>
        )}

        {captainProfile && (
          <div className="space-y-2.5 rounded-lg bg-secondary/60 px-3.5 py-3 text-[13px]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-muted-foreground">
                {tr("Complement gap:", "互补缺口：")}{" "}
                <strong className="font-semibold text-foreground">
                  {phaseName(captainProfile.topGapKey)}
                </strong>
              </span>
              <span className="font-semibold text-foreground tabular-nums">
                {captainProfile.proj.total.toFixed(1)} pts
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                {
                  label: tr("Auto", "自动"),
                  pts: captainProfile.proj.auto,
                  pct: captainProfile.zAuto * 100,
                  gap: captainProfile.gaps.auto * 100,
                },
                {
                  label: tr("Teleop", "手动"),
                  pts: captainProfile.proj.teleop,
                  pct: captainProfile.zTeleop * 100,
                  gap: captainProfile.gaps.teleop * 100,
                },
                {
                  label: tr("Endgame", "终局"),
                  pts: captainProfile.proj.endgame,
                  pct: captainProfile.zEndgame * 100,
                  gap: captainProfile.gaps.endgame * 100,
                },
              ].map((p) => (
                <div key={p.label} className="space-y-1">
                  <div className="flex justify-between gap-1 tabular-nums">
                    <span className="font-medium text-foreground">
                      {p.label}
                    </span>
                    <span className="text-muted-foreground">
                      {p.pts.toFixed(1)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-background">
                    <div
                      className="h-full bg-primary transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{ width: `${Math.max(4, p.pct)}%` }}
                    />
                  </div>
                  <p className="text-[13px] text-muted-foreground tabular-nums">
                    {tr("Need", "需求")} {Math.round(p.gap)}%
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div
          role="group"
          aria-label={tr("Weight presets", "评分权重预设")}
          className="bp-segmented w-full"
        >
          {PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                className="bp-segmented-item px-2"
                aria-pressed={active}
                data-active={active ? "true" : "false"}
                onClick={() => setWeights(preset.weights)}
              >
                {tr(preset.en, preset.zh)}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Switch
              id="hide-dnp-switch"
              checked={hideDnp}
              onCheckedChange={setHideDnp}
            />
            <Label
              htmlFor="hide-dnp-switch"
              className="cursor-pointer text-[13px] font-medium"
            >
              {tr("Hide DNP", "隐藏 DNP")}
            </Label>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-[13px]"
            onClick={() => setShowWeights((s) => !s)}
          >
            {showWeights
              ? tr("Hide weights", "收起权重")
              : tr("Tune weights", "调整权重")}
          </Button>
        </div>

        {showWeights && (
          <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
            {WEIGHT_KEYS.map(({ key, en, zh }) => (
              <div key={key} className="space-y-1.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="inline-flex items-center gap-1.5 text-foreground">
                    {tr(en, zh)}
                    {key === "synergy" && (
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <button
                              type="button"
                              aria-label={tr(
                                "About synergy score",
                                "关于互补度评分",
                              )}
                              className="inline-flex size-4 items-center justify-center rounded-full text-muted-foreground transition-[color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-foreground"
                            />
                          }
                        >
                          <Info className="size-3.5" />
                        </TooltipTrigger>
                        <TooltipContent className="text-[13px]">
                          {tr(
                            "Rewards candidates strong in the phases where the selected captain has the largest gap.",
                            "优先加权在当前队长相对薄弱阶段表现突出的搭档。",
                          )}
                        </TooltipContent>
                      </Tooltip>
                    )}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {weights[key].toFixed(2)}
                  </span>
                </div>
                <Slider
                  aria-label={tr(en, zh)}
                  min={0}
                  max={1}
                  step={0.05}
                  value={[weights[key]]}
                  onValueChange={(val) => {
                    const next = Array.isArray(val) ? val[0] : val;
                    if (typeof next === "number") {
                      setWeights((prev) => ({ ...prev, [key]: next }));
                    }
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {isAdmin && activeSlotLabel && (
        <p className="text-[13px] text-muted-foreground tabular-nums">
          {tr("Pick assigns to:", "点击「选择」将填入：")}{" "}
          <strong className="font-semibold text-foreground">
            {activeSlotLabel}
          </strong>
        </p>
      )}

      <div className="max-h-[60dvh] divide-y divide-border overflow-y-auto border-y border-border pr-1">
        {ranked.length === 0 ? (
          <p className="py-8 text-center text-[15px] text-muted-foreground">
            {tr("No available teams remaining.", "已无可选队伍。")}
          </p>
        ) : (
          ranked.map((partner, idx) => {
            const raw = teamMap.get(partner.teamNumber);
            const bdCount = raw?.stats.tagCounts["broke_down"] ?? 0;
            const scoutAvg = raw?.stats.totalPts?.avg;
            const scoutN = raw?.stats.scoutedMatchCount ?? 0;
            const isBusy = busyTeam === partner.teamNumber;
            const synergyReasons = partner.reasons.filter(
              (r) => !r.startsWith("Breakdown risk"),
            );
            const riskReasons = partner.reasons.filter((r) =>
              r.startsWith("Breakdown risk"),
            );

            return (
              <div
                key={partner.teamNumber}
                className={cn(
                  "py-3.5 transition-[background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-secondary/40",
                  partner.teamNumber === TEAM_NUMBER &&
                    "border-l-2 border-l-bp-gold bg-bp-gold/8 pl-3",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-[13px] text-muted-foreground tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="font-display text-[15px] font-bold text-foreground tabular-nums">
                        {partner.teamNumber}
                      </span>
                      {partner.nickname && (
                        <span className="max-w-40 truncate text-[13px] text-muted-foreground">
                          {partner.nickname}
                        </span>
                      )}
                      {partner.tier && (
                        <span
                          className={cn(
                            "text-[13px]",
                            tierTextClass(partner.tier),
                          )}
                        >
                          {partner.tier}
                        </span>
                      )}
                      {bdCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[13px] font-medium text-destructive tabular-nums">
                          <AlertTriangle className="size-3.5" />
                          {bdCount}× BD
                        </span>
                      )}
                    </div>

                    <p className="text-[13px] text-muted-foreground tabular-nums">
                      EPA {raw?.epaTotal != null ? raw.epaTotal.toFixed(1) : "-"}
                      {", "}
                      {tr("Scout", "侦察")}{" "}
                      {scoutAvg != null ? scoutAvg.toFixed(1) : "-"} (n={scoutN})
                      {", "}A {partner.blended.auto.toFixed(1)} / T{" "}
                      {partner.blended.teleop.toFixed(1)} / E{" "}
                      {partner.blended.endgame.toFixed(1)}
                    </p>

                    {(synergyReasons.length > 0 || riskReasons.length > 0) && (
                      <p className="text-[13px]">
                        {synergyReasons.length > 0 && (
                          <span className="text-foreground/85">
                            {synergyReasons.map(translateReason).join(", ")}
                          </span>
                        )}
                        {synergyReasons.length > 0 &&
                          riskReasons.length > 0 && (
                            <span className="text-muted-foreground">, </span>
                          )}
                        {riskReasons.length > 0 && (
                          <span className="font-medium text-destructive tabular-nums">
                            {riskReasons.map(translateReason).join(", ")}
                          </span>
                        )}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="font-display text-[1.5rem] leading-none font-bold text-primary tabular-nums">
                      {partner.score.toFixed(0)}
                    </span>
                    <div className="h-1 w-14 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full bg-primary transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        style={{
                          width: `${Math.min(100, Math.max(0, partner.score))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {isAdmin && (
                  <div className="mt-2.5 flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-[13px]"
                      disabled={isBusy || !onToggleDeclined}
                      onClick={() => onToggleDeclined?.(partner.teamNumber)}
                    >
                      <Ban className="size-3.5" />
                      {tr("Decline", "婉拒")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="text-[13px]"
                      disabled={isBusy || !activeSlotLabel || !onPickTeam}
                      onClick={() => onPickTeam?.(partner.teamNumber)}
                    >
                      <Check className="size-3.5" />
                      {tr("Pick", "选择")}
                    </Button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
