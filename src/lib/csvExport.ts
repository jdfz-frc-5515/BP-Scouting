import {
  allMatchFields,
  computeMatchPoints,
  pitFields,
  type CompLevel,
  type MetricValue,
} from "../config/gameConfig";
import type { TeamStats } from "../../convex/lib/analytics";

export type CsvTeamRow = {
  number: number;
  nickname: string;
  city?: string;
  stateProv?: string;
  country?: string;
  tbaRank?: number;
  tbaWins?: number;
  tbaLosses?: number;
  tbaTies?: number;
  tbaRankingScore?: number;
  epaTotal?: number;
  epaAuto?: number;
  epaTeleop?: number;
  epaEndgame?: number;
  tier: string | null;
  pitScouted: boolean;
  stats: TeamStats;
};

export type CsvMatchReportRow = {
  matchKey: string;
  compLevel: CompLevel;
  matchNumber: number;
  teamNumber: number;
  alliance: "red" | "blue";
  claimRole: "primary" | "secondary";
  status: "claimed" | "submitted";
  scoutName: string;
  metrics: Record<string, MetricValue>;
  playedDefense: boolean;
  driverRating: number;
  defenseRating?: number;
  tags: string[];
  autoNotes: string;
  teleopNotes: string;
  endgameNotes?: string;
  updatedAt: number;
};

export type CsvPitReportRow = {
  teamNumber: number;
  scoutName: string;
  photoStorageId?: string;
  answers: Record<string, MetricValue>;
  notes: string;
  updatedAt: number;
};

const UTF8_BOM = "\uFEFF";
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

function formatCell(value: unknown, guardFormula = true): string {
  if (value === null || value === undefined) return "";
  // Keep numeric values (including negatives) unprefixed so Excel treats them as numbers.
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  let text = String(value);
  if (guardFormula && FORMULA_PREFIX_RE.test(text)) {
    text = `'${text}`;
  }
  if (
    text.includes('"') ||
    text.includes(",") ||
    text.includes("\n") ||
    text.includes("\r")
  ) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function buildCsv(headers: readonly string[], rows: readonly unknown[][]): string {
  const lines = [headers.map((h) => formatCell(h, false)).join(",")];
  for (const row of rows) {
    lines.push(row.map((cell) => formatCell(cell)).join(","));
  }
  return `${UTF8_BOM}${lines.join("\r\n")}`;
}

function pct(value: number | null): number | "" {
  return value === null ? "" : Math.round(value * 1000) / 10;
}

function isoTime(ms: number): string {
  return Number.isFinite(ms) ? new Date(ms).toISOString() : "";
}

export function buildTeamsSummaryCsv(teams: readonly CsvTeamRow[]): string {
  const headers = [
    "Team Number",
    "Nickname",
    "City",
    "State/Prov",
    "Country",
    "TBA Rank",
    "W",
    "L",
    "T",
    "Ranking Score",
    "EPA Total",
    "EPA Auto",
    "EPA Teleop",
    "EPA Endgame",
    "Pick Tier",
    "Pit Scouted",
    "Scouted Matches",
    "Raw Reports",
    "Total Avg",
    "Total Median",
    "Total Min",
    "Total Max",
    "Total SD",
    "Auto Avg",
    "Auto Median",
    "Teleop Avg",
    "Teleop Median",
    "Endgame Avg",
    "Endgame Median",
    "Climb %",
    "Driver Avg",
    "Defense Avg",
    "Defense Play %",
    "Breakdowns",
  ];

  const rows = teams.map((t) => [
    t.number,
    t.nickname,
    t.city ?? "",
    t.stateProv ?? "",
    t.country ?? "",
    t.tbaRank ?? "",
    t.tbaWins ?? "",
    t.tbaLosses ?? "",
    t.tbaTies ?? "",
    t.tbaRankingScore ?? "",
    t.epaTotal ?? "",
    t.epaAuto ?? "",
    t.epaTeleop ?? "",
    t.epaEndgame ?? "",
    t.tier ?? "",
    t.pitScouted,
    t.stats.scoutedMatchCount,
    t.stats.rawReportCount,
    t.stats.totalPts?.avg ?? "",
    t.stats.totalPts?.median ?? "",
    t.stats.totalPts?.min ?? "",
    t.stats.totalPts?.max ?? "",
    t.stats.totalPts?.sd ?? "",
    t.stats.autoPts?.avg ?? "",
    t.stats.autoPts?.median ?? "",
    t.stats.teleopPts?.avg ?? "",
    t.stats.teleopPts?.median ?? "",
    t.stats.endgamePts?.avg ?? "",
    t.stats.endgamePts?.median ?? "",
    pct(t.stats.climbSuccessRate),
    t.stats.avgDriverRating ?? "",
    t.stats.avgDefenseRating ?? "",
    pct(t.stats.defensePlayRate),
    t.stats.tagCounts.broke_down ?? 0,
  ]);

  return buildCsv(headers, rows);
}

export function buildMatchReportsCsv(
  reports: readonly CsvMatchReportRow[],
): string {
  const fieldKeys = allMatchFields.map((f) => f.key);
  const headers = [
    "Match Key",
    "Comp Level",
    "Match Number",
    "Team Number",
    "Alliance",
    "Claim Role",
    "Status",
    "Scout Name",
    "Auto Pts",
    "Teleop Pts",
    "Endgame Pts",
    "Total Pts",
    ...fieldKeys,
    "Played Defense",
    "Driver Rating",
    "Defense Rating",
    "Tags",
    "Auto Notes",
    "Teleop Notes",
    "Endgame Notes",
    "Updated At",
  ];

  const rows = reports.map((r) => {
    const pts = computeMatchPoints(r.metrics);
    return [
      r.matchKey,
      r.compLevel,
      r.matchNumber,
      r.teamNumber,
      r.alliance,
      r.claimRole,
      r.status,
      r.scoutName,
      pts.auto,
      pts.teleop,
      pts.endgame,
      pts.total,
      ...fieldKeys.map((key) => r.metrics[key] ?? ""),
      r.playedDefense,
      r.driverRating,
      r.defenseRating ?? "",
      r.tags.join("; "),
      r.autoNotes,
      r.teleopNotes,
      r.endgameNotes ?? "",
      isoTime(r.updatedAt),
    ];
  });

  return buildCsv(headers, rows);
}

export function buildPitReportsCsv(
  pitReports: readonly CsvPitReportRow[],
): string {
  const fieldKeys = pitFields.map((f) => f.key);
  const headers = [
    "Team Number",
    "Scout Name",
    "Has Photo",
    ...fieldKeys,
    "Notes",
    "Updated At",
  ];

  const rows = pitReports.map((p) => [
    p.teamNumber,
    p.scoutName,
    Boolean(p.photoStorageId),
    ...fieldKeys.map((key) => p.answers[key] ?? ""),
    p.notes,
    isoTime(p.updatedAt),
  ]);

  return buildCsv(headers, rows);
}

export function downloadCsv(filename: string, csvText: string): void {
  const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
