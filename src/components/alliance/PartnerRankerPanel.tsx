import { AlertTriangle, Ban, Check, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import {
  DEFAULT_PARTNER_WEIGHTS,
  predictMatch,
  rankPartnersForCaptain,
  type PartnerWeights,
  type TeamStats,
} from "../../../convex/lib/analytics";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
    en: "Offense Heavy",
    zh: "强进攻",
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
    en: "Endgame / Climb",
    zh: "终局爬升",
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
    en: "2nd Pick Defense",
    zh: "二轮防守",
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

function tierBadgeClass(tier: string | null): string {
  switch (tier?.toLowerCase()) {
    case "tier 1":
      return "bg-bp-gold text-bp-navy border-bp-gold/60";
    case "tier 2":
      return "bg-bp-blue/15 text-bp-blue border-bp-blue/30";
    case "tier 3":
      return "bg-secondary text-secondary-foreground border-border";
    case "dnp":
      return "bg-destructive/15 text-destructive border-destructive/30";
    default:
      return "bg-muted text-muted-foreground border-border";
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
  const [weights, setWeights] = useState<PartnerWeights>(DEFAULT_PARTNER_WEIGHTS);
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
    [rankerInputs, captainTeamNumber, weights, excludedTeamNumbers, hideDnp, priorK],
  );

  // Reuse predictMatch's blendRobot output to mirror captain phase gaps exactly.
  const captainProfile = useMemo(() => {
    if (rankerInputs.length === 0) return null;
    const allProj = predictMatch({ red: rankerInputs, blue: [], priorK }).red.robots;
    const capProj = allProj.find((r) => r.teamNumber === captainTeamNumber);
    if (!capProj) return null;
    const zAuto = normValue(allProj.map((p) => p.auto), capProj.auto);
    const zTeleop = normValue(allProj.map((p) => p.teleop), capProj.teleop);
    const zEndgame = normValue(allProj.map((p) => p.endgame), capProj.endgame);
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
    return { proj: capProj, zAuto, zTeleop, zEndgame, gaps };
  }, [rankerInputs, captainTeamNumber, priorK]);

  const translateReason = (reason: string): string => {
    if (reason === "Complements auto") return tr("Complements auto", "互补自动");
    if (reason === "Complements teleop") return tr("Complements teleop", "互补手动");
    if (reason === "Complements endgame") return tr("Complements endgame", "互补终局");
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
    captainTeam !== undefined && !excludedTeamNumbers.includes(captainTeamNumber);

  const activePresetId = PRESETS.find((p) =>
    WEIGHT_KEYS.every((k) => Math.abs(p.weights[k.key] - weights[k.key]) < 0.001),
  )?.id;

  return (
    <Card className="flex flex-col">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-1.5 text-base">
            <Sparkles className="size-4 text-bp-gold" />
            {tr("Captain Partner Ranker", "队长搭档评分")}
          </CardTitle>
          <Badge variant="secondary" className="tabular-nums">
            {ranked.length} {tr("avail", "可选")}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-44 flex-1">
            <Select
              value={String(captainTeamNumber)}
              onValueChange={(val) => {
                const num = Number(val);
                if (Number.isFinite(num) && num > 0) onCaptainChange(num);
              }}
            >
              <SelectTrigger className="w-full">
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
                captainTeamNumber === TEAM_NUMBER &&
                  "bg-bp-gold text-bp-navy hover:bg-bp-gold/90",
              )}
              onClick={() => onCaptainChange(TEAM_NUMBER)}
            >
              {tr("5515 Captain", "5515 队长")}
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
              "w-full justify-center",
              captainTeamNumber === TEAM_NUMBER &&
                "border-bp-gold bg-bp-gold/15 text-bp-navy hover:bg-bp-gold/25 dark:text-bp-gold",
            )}
            onClick={() => onPickTeam(captainTeamNumber)}
          >
            <Check className="size-3.5" />
            {tr(
              `Pick ${captainTeamNumber} → ${activeSlotLabel}`,
              `选择 ${captainTeamNumber} → ${activeSlotLabel}`,
            )}
          </Button>
        )}

        {captainProfile && (
          <div className="space-y-1.5 rounded-lg bg-muted/60 p-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-muted-foreground">
                {tr("Captain profile & complement need", "队长能力与互补缺口")}
              </span>
              <span className="font-mono font-bold tabular-nums">
                {captainProfile.proj.total.toFixed(1)} pts
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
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
                <div key={p.label} className="space-y-0.5">
                  <div className="flex justify-between tabular-nums">
                    <span className="font-medium">{p.label}</span>
                    <span>{p.pts.toFixed(1)}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-background">
                    <div
                      className="h-full bg-bp-blue"
                      style={{ width: `${Math.max(4, p.pct)}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-muted-foreground tabular-nums">
                    {tr("Need", "需求")} {Math.round(p.gap)}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((preset) => (
            <Button
              key={preset.id}
              type="button"
              size="xs"
              variant={activePresetId === preset.id ? "default" : "outline"}
              onClick={() => setWeights(preset.weights)}
            >
              {tr(preset.en, preset.zh)}
            </Button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Switch
              id="hide-dnp-switch"
              checked={hideDnp}
              onCheckedChange={setHideDnp}
            />
            <Label
              htmlFor="hide-dnp-switch"
              className="cursor-pointer text-xs font-medium"
            >
              {tr("Hide DNP", "隐藏 DNP")}
            </Label>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setShowWeights((s) => !s)}
          >
            {showWeights
              ? tr("Hide weights", "收起权重")
              : tr("Tune weights", "调整权重")}
          </Button>
        </div>

        {showWeights && (
          <div className="grid gap-2.5 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
            {WEIGHT_KEYS.map(({ key, en, zh }) => (
              <div key={key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span>{tr(en, zh)}</span>
                  <span className="font-mono tabular-nums text-muted-foreground">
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
      </CardHeader>

      <CardContent className="space-y-2 pt-0">
        {isAdmin && activeSlotLabel && (
          <p className="text-xs text-muted-foreground">
            {tr("1-tap Pick assigns to:", "点击「选择」将填入：")}{" "}
            <strong className="text-foreground">{activeSlotLabel}</strong>
          </p>
        )}

        <div className="max-h-[60dvh] space-y-2 overflow-y-auto pr-1">
          {ranked.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {tr("No available teams remaining.", "已无可选队伍。")}
            </p>
          ) : (
            ranked.map((partner, idx) => {
              const raw = teamMap.get(partner.teamNumber);
              const bdCount = raw?.stats.tagCounts["broke_down"] ?? 0;
              const scoutAvg = raw?.stats.totalPts?.avg;
              const scoutN = raw?.stats.scoutedMatchCount ?? 0;
              const isBusy = busyTeam === partner.teamNumber;

              return (
                <div
                  key={partner.teamNumber}
                  className={cn(
                    "space-y-1.5 rounded-lg border p-2.5 transition-colors hover:bg-muted/30",
                    partner.teamNumber === TEAM_NUMBER && "border-bp-gold bg-bp-gold/10",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-muted-foreground tabular-nums">
                          #{idx + 1}
                        </span>
                        <span className="text-sm font-bold tabular-nums">
                          {partner.teamNumber}
                        </span>
                        {partner.nickname && (
                          <span className="max-w-36 truncate text-xs text-muted-foreground">
                            {partner.nickname}
                          </span>
                        )}
                        {partner.tier && (
                          <Badge
                            variant="outline"
                            className={cn(
                              "px-1.5 text-[10px]",
                              tierBadgeClass(partner.tier),
                            )}
                          >
                            {partner.tier}
                          </Badge>
                        )}
                        {bdCount > 0 && (
                          <Badge variant="destructive" className="gap-0.5 px-1.5 text-[10px]">
                            <AlertTriangle className="size-2.5" />
                            {bdCount}× BD
                          </Badge>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground tabular-nums">
                        <span>
                          EPA {raw?.epaTotal != null ? raw.epaTotal.toFixed(1) : "—"}
                        </span>
                        <span>·</span>
                        <span>
                          {tr("Scout", "侦察")}{" "}
                          {scoutAvg != null ? scoutAvg.toFixed(1) : "—"} (n={scoutN})
                        </span>
                        <span>·</span>
                        <span>
                          A {partner.blended.auto.toFixed(1)} / T{" "}
                          {partner.blended.teleop.toFixed(1)} / E{" "}
                          {partner.blended.endgame.toFixed(1)}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-base font-extrabold leading-none tabular-nums text-bp-blue">
                        {partner.score.toFixed(0)}
                      </span>
                      <div className="h-1 w-12 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full bg-bp-blue"
                          style={{
                            width: `${Math.min(100, Math.max(0, partner.score))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {partner.reasons.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {partner.reasons.map((r) => (
                        <Badge
                          key={r}
                          variant={
                            r.startsWith("Breakdown risk")
                              ? "destructive"
                              : "secondary"
                          }
                          className="px-1.5 py-0 text-[10px] font-normal"
                        >
                          {translateReason(r)}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {isAdmin && (
                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={isBusy || !onToggleDeclined}
                        onClick={() => onToggleDeclined?.(partner.teamNumber)}
                      >
                        <Ban className="size-3" />
                        {tr("Declined", "婉拒")}
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        disabled={isBusy || !activeSlotLabel || !onPickTeam}
                        onClick={() => onPickTeam?.(partner.teamNumber)}
                      >
                        <Check className="size-3" />
                        {tr("Pick", "选择")}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </CardContent>
    </Card>
  );
}
