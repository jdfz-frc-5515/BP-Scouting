import { useState } from "react";
import {
  formatMatchLabel,
  type CompLevel,
} from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { MatchHistoryPoint } from "../../../convex/lib/analytics";

function parseMatchLabel(
  matchKey: string,
  compLevel: CompLevel,
  matchNumber: number,
): string {
  const match = /_(?:ef|qf|sf|f)(\d+)m\d+$/i.exec(matchKey);
  const setNumber = match ? Number(match[1]) : 1;
  return formatMatchLabel(compLevel, setNumber, matchNumber);
}

function niceMax(rawMax: number): number {
  if (rawMax <= 0) return 10;
  const rough = rawMax * 1.15;
  const step = rough <= 20 ? 5 : rough <= 60 ? 10 : rough <= 150 ? 20 : 50;
  return Math.ceil(rough / step) * step;
}

const AUTO_COLOR = "var(--chart-1)";
const TELEOP_COLOR = "var(--chart-3)";
const ENDGAME_COLOR = "var(--chart-2)";

export function MatchTrendChart({
  data,
  median,
  className,
}: {
  data: readonly MatchHistoryPoint[];
  median: number | null;
  className?: string;
}) {
  const { tr } = useI18n();
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div
        className={cn(
          "flex h-40 items-center justify-center border-y border-dashed border-border text-[13px] text-muted-foreground",
          className,
        )}
      >
        {tr("No match history yet.", "暂无比赛趋势数据。")}
      </div>
    );
  }

  const W = 600;
  const H = 248;
  const pad = { top: 20, right: 16, bottom: 32, left: 42 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxVal = Math.max(
    ...data.map((d) =>
      Math.max(d.totalPts, d.autoPts + d.teleopPts + d.endgamePts),
    ),
    median ?? 0,
    10,
  );
  const yMax = niceMax(maxVal);
  const yTicks = [0, yMax / 2, yMax];

  const slotW = plotW / data.length;
  const barW = Math.min(34, Math.max(10, slotW * 0.56));
  const xCenter = (i: number) => pad.left + slotW * i + slotW / 2;
  const yScale = (val: number) => pad.top + plotH - (val / yMax) * plotH;

  const totalPath = data
    .map(
      (d, i) =>
        `${i === 0 ? "M" : "L"} ${xCenter(i).toFixed(1)} ${yScale(d.totalPts).toFixed(1)}`,
    )
    .join(" ");

  const labelStep = data.length > 9 ? Math.ceil(data.length / 8) : 1;
  const activePoint = activeIdx !== null ? (data[activeIdx] ?? null) : null;

  return (
    <div className={cn("space-y-3", className)}>
      <div className="border-y border-border">
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border/70 py-2 text-[13px]">
          {activePoint ? (
            <>
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <span
                  className={cn(
                    "inline-block size-2 rounded-full",
                    activePoint.alliance === "red"
                      ? "bg-alliance-red"
                      : "bg-alliance-blue",
                  )}
                />
                <span className="tabular-nums">
                  {parseMatchLabel(
                    activePoint.matchKey,
                    activePoint.compLevel,
                    activePoint.matchNumber,
                  )}
                </span>
                <span className="tabular-nums">
                  {activePoint.totalPts} {tr("pts", "分")}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block size-2 rounded-[2px]"
                    style={{ backgroundColor: AUTO_COLOR }}
                  />
                  {tr("Auto", "自动")} {activePoint.autoPts}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block size-2 rounded-[2px]"
                    style={{ backgroundColor: TELEOP_COLOR }}
                  />
                  {tr("Teleop", "手动")} {activePoint.teleopPts}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block size-2 rounded-[2px]"
                    style={{ backgroundColor: ENDGAME_COLOR }}
                  />
                  {tr("Endgame", "终局")} {activePoint.endgamePts}
                </span>
                <span>
                  {tr("Driver", "操控")} {activePoint.driverRating}
                  {activePoint.defenseRating !== null &&
                    `, ${tr("Defense", "防守")} ${activePoint.defenseRating}`}
                </span>
              </div>
            </>
          ) : (
            <span className="text-muted-foreground">
              {tr(
                "Hover or tap a match bar to inspect point breakdown.",
                "悬停或点击柱体查看单场得分拆解。",
              )}
            </span>
          )}
        </div>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full py-2 select-none"
          role="img"
          aria-label={tr("Match points trend chart", "单场得分趋势图")}
        >
          {yTicks.map((tick) => {
            const y = yScale(tick);
            return (
              <g key={tick}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={W - pad.right}
                  y2={y}
                  stroke="var(--border)"
                  strokeDasharray={tick === 0 ? undefined : "3 3"}
                  strokeWidth={1}
                />
                <text
                  x={pad.left - 8}
                  y={y + 4.5}
                  textAnchor="end"
                  fill="var(--muted-foreground)"
                  fontSize="13"
                  className="tabular-nums"
                >
                  {Math.round(tick)}
                </text>
              </g>
            );
          })}

          {data.map((point, i) => {
            const cx = xCenter(i);
            const x = cx - barW / 2;
            const autoH = Math.max(0, (point.autoPts / yMax) * plotH);
            const teleopH = Math.max(0, (point.teleopPts / yMax) * plotH);
            const endgameH = Math.max(0, (point.endgamePts / yMax) * plotH);
            const base = pad.top + plotH;
            const yAuto = base - autoH;
            const yTeleop = yAuto - teleopH;
            const yEndgame = yTeleop - endgameH;
            const isSelected = activeIdx === i;
            const showLabel = i % labelStep === 0 || i === data.length - 1;
            const dimOpacity = activeIdx === null || isSelected ? 0.92 : 0.35;

            return (
              <g
                key={point.matchKey}
                className="cursor-pointer outline-none"
                tabIndex={0}
                onMouseEnter={() => setActiveIdx(i)}
                onMouseLeave={() =>
                  setActiveIdx((cur) => (cur === i ? null : cur))
                }
                onFocus={() => setActiveIdx(i)}
                onBlur={() => setActiveIdx((cur) => (cur === i ? null : cur))}
                onClick={() => setActiveIdx((cur) => (cur === i ? null : i))}
              >
                <rect
                  x={cx - slotW / 2}
                  y={pad.top}
                  width={slotW}
                  height={plotH}
                  fill={isSelected ? "var(--secondary)" : "transparent"}
                  opacity={0.7}
                />
                {autoH > 0 && (
                  <rect
                    x={x}
                    y={yAuto}
                    width={barW}
                    height={autoH}
                    fill={AUTO_COLOR}
                    opacity={dimOpacity}
                  />
                )}
                {teleopH > 0 && (
                  <rect
                    x={x}
                    y={yTeleop}
                    width={barW}
                    height={teleopH}
                    fill={TELEOP_COLOR}
                    opacity={dimOpacity}
                  />
                )}
                {endgameH > 0 && (
                  <rect
                    x={x}
                    y={yEndgame}
                    width={barW}
                    height={endgameH}
                    fill={ENDGAME_COLOR}
                    opacity={isSelected || activeIdx === null ? 0.96 : 0.35}
                    rx={1}
                  />
                )}
                {showLabel && (
                  <text
                    x={cx}
                    y={H - 8}
                    textAnchor="middle"
                    fill={
                      isSelected
                        ? "var(--foreground)"
                        : "var(--muted-foreground)"
                    }
                    fontSize="13"
                    fontWeight={isSelected ? 600 : 400}
                    className="tabular-nums"
                  >
                    {parseMatchLabel(
                      point.matchKey,
                      point.compLevel,
                      point.matchNumber,
                    )}
                  </text>
                )}
              </g>
            );
          })}

          {median !== null && (
            <g className="pointer-events-none">
              <line
                x1={pad.left}
                y1={yScale(median)}
                x2={W - pad.right}
                y2={yScale(median)}
                stroke="var(--alliance-red)"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
              <text
                x={W - pad.right}
                y={Math.max(pad.top + 12, yScale(median) - 6)}
                textAnchor="end"
                fill="var(--alliance-red)"
                stroke="var(--background)"
                strokeWidth={4}
                paintOrder="stroke"
                fontSize="13"
                fontWeight={600}
                className="tabular-nums"
              >
                {tr("Median", "中位")} {median}
              </text>
            </g>
          )}

          {data.length > 1 && (
            <>
              <path
                d={totalPath}
                fill="none"
                stroke="var(--background)"
                strokeWidth={3.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                className="pointer-events-none"
              />
              <path
                d={totalPath}
                fill="none"
                stroke="var(--foreground)"
                strokeWidth={1.75}
                strokeLinejoin="round"
                strokeLinecap="round"
                className="pointer-events-none"
              />
            </>
          )}

          {data.map((point, i) => (
            <circle
              key={`dot-${point.matchKey}`}
              cx={xCenter(i)}
              cy={yScale(point.totalPts)}
              r={activeIdx === i ? 5 : 3.25}
              fill="var(--background)"
              stroke="var(--foreground)"
              strokeWidth={1.75}
              className="pointer-events-none"
            />
          ))}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block size-2.5 rounded-[2px]"
            style={{ backgroundColor: AUTO_COLOR }}
          />
          {tr("Auto", "自动")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block size-2.5 rounded-[2px]"
            style={{ backgroundColor: TELEOP_COLOR }}
          />
          {tr("Teleop", "手动")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block size-2.5 rounded-[2px]"
            style={{ backgroundColor: ENDGAME_COLOR }}
          />
          {tr("Endgame", "终局")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3.5 bg-foreground" />
          {tr("Total", "总分")}
        </span>
        {median !== null && (
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <span className="inline-block w-3.5 border-t-2 border-dashed border-alliance-red" />
            {tr("Median", "中位数")} ({median})
          </span>
        )}
      </div>
    </div>
  );
}

export function Sparkline({
  data,
  median,
  color = "var(--chart-1)",
  className,
}: {
  data: readonly MatchHistoryPoint[];
  median?: number | null;
  color?: string;
  className?: string;
}) {
  const { tr } = useI18n();

  if (data.length === 0) {
    return (
      <div
        className={cn(
          "flex h-16 items-center justify-center bg-secondary/40 text-[13px] text-muted-foreground",
          className,
        )}
      >
        {tr("No data", "无数据")}
      </div>
    );
  }

  const W = 220;
  const H = 64;
  const padX = 8;
  const padY = 8;
  const plotW = W - padX * 2;
  const plotH = H - padY * 2;

  const maxVal = Math.max(...data.map((d) => d.totalPts), median ?? 0, 10);
  const yMax = niceMax(maxVal);
  const xPos = (i: number) =>
    data.length === 1 ? W / 2 : padX + (i / (data.length - 1)) * plotW;
  const yPos = (val: number) => padY + plotH - (val / yMax) * plotH;

  const linePath = data
    .map(
      (d, i) =>
        `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yPos(d.totalPts).toFixed(1)}`,
    )
    .join(" ");
  const areaPath =
    data.length > 1
      ? `${linePath} L ${xPos(data.length - 1).toFixed(1)} ${(padY + plotH).toFixed(1)} L ${xPos(0).toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
      : "";

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={cn("h-16 w-full select-none", className)}
      role="img"
      aria-label={tr("Match score sparkline", "得分趋势折线图")}
    >
      <line
        x1={padX}
        y1={padY + plotH}
        x2={W - padX}
        y2={padY + plotH}
        stroke="var(--border)"
        strokeWidth={1}
      />
      {median != null && (
        <line
          x1={padX}
          y1={yPos(median)}
          x2={W - padX}
          y2={yPos(median)}
          stroke="var(--alliance-red)"
          strokeWidth={1}
          strokeDasharray="4 3"
          opacity={0.75}
        />
      )}
      {areaPath && <path d={areaPath} fill={color} opacity={0.12} />}
      {data.length > 1 && (
        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {data.map((point, i) => (
        <circle
          key={point.matchKey}
          cx={xPos(i)}
          cy={yPos(point.totalPts)}
          r={2.8}
          fill="var(--background)"
          stroke={color}
          strokeWidth={1.75}
        >
          <title>
            {`${parseMatchLabel(point.matchKey, point.compLevel, point.matchNumber)}: ${point.totalPts} ${tr("pts", "分")}`}
          </title>
        </circle>
      ))}
    </svg>
  );
}
