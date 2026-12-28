// Single source of truth for season-specific scouting fields, scoring, and labels.
// Swap this file at Kickoff; schema, analytics, and forms adapt automatically.

export const TEAM_NUMBER = 5515;
export const TEAM_NAME = "Blue Power Robotics";
export const SEASON_YEAR = 2027;

export type CompLevel = "pr" | "qm" | "ef" | "qf" | "sf" | "f";
export type MatchSectionKey = "auto" | "teleop" | "endgame";
export type MetricValue = number | string | boolean;
export type LocalizedText = { en: string; zh: string };
export type TagSentiment = "pos" | "neg" | "neutral";

export type FieldOption = {
  value: string;
  label: LocalizedText;
  points?: number;
};

export type MatchFieldDescriptor = {
  key: string;
  type: "counter" | "choice" | "boolean";
  label: LocalizedText;
  bigStep?: number;
  points?: number;
  options?: FieldOption[];
  defaultValue: MetricValue;
  isNegative?: boolean;
};

export type MatchSectionDescriptor = {
  key: MatchSectionKey;
  label: LocalizedText;
  fields: MatchFieldDescriptor[];
};

export type TagDescriptor = {
  key: string;
  label: LocalizedText;
  sentiment: TagSentiment;
};

export type PitFieldDescriptor = {
  key: string;
  type: "counter" | "choice" | "boolean";
  label: LocalizedText;
  bigStep?: number;
  options?: FieldOption[];
  defaultValue: MetricValue;
};

export const matchSections: readonly MatchSectionDescriptor[] = [
  {
    key: "auto",
    label: { en: "Auto", zh: "自动阶段" },
    fields: [
      {
        key: "autoLeave",
        type: "boolean",
        label: { en: "Leave Starting Zone", zh: "离开起点" },
        points: 3,
        defaultValue: false,
      },
      {
        key: "autoPrimary",
        type: "counter",
        label: { en: "Auto Primary", zh: "自动主目标" },
        bigStep: 3,
        points: 6,
        defaultValue: 0,
      },
      {
        key: "autoSecondary",
        type: "counter",
        label: { en: "Auto Secondary", zh: "自动副目标" },
        bigStep: 3,
        points: 4,
        defaultValue: 0,
      },
    ],
  },
  {
    key: "teleop",
    label: { en: "Teleop", zh: "手动阶段" },
    fields: [
      {
        key: "teleopPrimary",
        type: "counter",
        label: { en: "Teleop Primary", zh: "手动主目标" },
        bigStep: 5,
        points: 4,
        defaultValue: 0,
      },
      {
        key: "teleopSecondary",
        type: "counter",
        label: { en: "Teleop Secondary", zh: "手动副目标" },
        bigStep: 5,
        points: 2,
        defaultValue: 0,
      },
      {
        key: "teleopMisses",
        type: "counter",
        label: { en: "Teleop Misses", zh: "手动失误" },
        bigStep: 3,
        points: 0,
        defaultValue: 0,
        isNegative: true,
      },
    ],
  },
  {
    key: "endgame",
    label: { en: "Endgame", zh: "终局阶段" },
    fields: [
      {
        key: "endgameClimb",
        type: "choice",
        label: { en: "Climb", zh: "爬升" },
        defaultValue: "none",
        options: [
          { value: "none", label: { en: "None", zh: "无" }, points: 0 },
          { value: "park", label: { en: "Park", zh: "停靠" }, points: 2 },
          { value: "low", label: { en: "Low", zh: "低位" }, points: 6 },
          { value: "high", label: { en: "High", zh: "高位" }, points: 12 },
          { value: "failed", label: { en: "Failed", zh: "失败" }, points: 0 },
        ],
      },
    ],
  },
];

export const tags: readonly TagDescriptor[] = [
  { key: "high_cycle", label: { en: "High Cycle", zh: "高循环" }, sentiment: "pos" },
  { key: "accurate", label: { en: "Accurate", zh: "精准" }, sentiment: "pos" },
  { key: "fast", label: { en: "Fast", zh: "速度快" }, sentiment: "pos" },
  { key: "reliable_climb", label: { en: "Reliable Climb", zh: "稳定爬升" }, sentiment: "pos" },
  { key: "strong_defense", label: { en: "Strong Defense", zh: "强防守" }, sentiment: "pos" },
  { key: "good_driver", label: { en: "Good Driver", zh: "操控出色" }, sentiment: "pos" },
  { key: "good_hp", label: { en: "Good HP", zh: "优秀操作员" }, sentiment: "neutral" },
  { key: "inconsistent", label: { en: "Inconsistent", zh: "不稳定" }, sentiment: "neg" },
  { key: "tippy", label: { en: "Tippy", zh: "易翻车" }, sentiment: "neg" },
  { key: "broke_down", label: { en: "Broke Down", zh: "故障停机" }, sentiment: "neg" },
];

export const pitFields: readonly PitFieldDescriptor[] = [
  {
    key: "drivetrain",
    type: "choice",
    label: { en: "Drivetrain", zh: "底盘类型" },
    defaultValue: "swerve",
    options: [
      { value: "swerve", label: { en: "Swerve", zh: "全向舵轮" } },
      { value: "tank", label: { en: "Tank", zh: "坦克" } },
      { value: "mecanum", label: { en: "Mecanum", zh: "麦克纳姆" } },
      { value: "other", label: { en: "Other", zh: "其他" } },
    ],
  },
  {
    key: "intakeType",
    type: "choice",
    label: { en: "Intake", zh: "吸取方式" },
    defaultValue: "both",
    options: [
      { value: "ground", label: { en: "Ground", zh: "地面" } },
      { value: "station", label: { en: "Station", zh: "补给站" } },
      { value: "both", label: { en: "Both", zh: "均可" } },
      { value: "none", label: { en: "None", zh: "无" } },
    ],
  },
  {
    key: "scoringCapability",
    type: "choice",
    label: { en: "Scoring", zh: "得分能力" },
    defaultValue: "both",
    options: [
      { value: "primary", label: { en: "Primary", zh: "主目标" } },
      { value: "secondary", label: { en: "Secondary", zh: "副目标" } },
      { value: "both", label: { en: "Both", zh: "均可" } },
      { value: "none", label: { en: "None", zh: "无" } },
    ],
  },
  {
    key: "maxClimb",
    type: "choice",
    label: { en: "Max Climb", zh: "最高爬升" },
    defaultValue: "none",
    options: [
      { value: "none", label: { en: "None", zh: "无" } },
      { value: "park", label: { en: "Park", zh: "停靠" } },
      { value: "low", label: { en: "Low", zh: "低位" } },
      { value: "high", label: { en: "High", zh: "高位" } },
    ],
  },
  {
    key: "gamePieceCapacity",
    type: "counter",
    label: { en: "Capacity", zh: "装载容量" },
    defaultValue: 1,
  },
  {
    key: "autoRoutesCount",
    type: "counter",
    label: { en: "Auto Routes", zh: "自动路线数" },
    defaultValue: 1,
  },
  {
    key: "hasVision",
    type: "boolean",
    label: { en: "Vision / AprilTag", zh: "视觉定位" },
    defaultValue: true,
  },
  {
    key: "weightLbs",
    type: "counter",
    label: { en: "Weight (lbs)", zh: "重量 (磅)" },
    bigStep: 5,
    defaultValue: 115,
  },
];

export const allMatchFields: readonly MatchFieldDescriptor[] =
  matchSections.flatMap((section) => section.fields);

export function defaultMatchMetrics(): Record<string, MetricValue> {
  const out: Record<string, MetricValue> = {};
  for (const field of allMatchFields) {
    out[field.key] = field.defaultValue;
  }
  return out;
}

export function defaultPitAnswers(): Record<string, MetricValue> {
  const out: Record<string, MetricValue> = {};
  for (const field of pitFields) {
    out[field.key] = field.defaultValue;
  }
  return out;
}

export function computeFieldPoints(
  field: MatchFieldDescriptor,
  value: MetricValue | undefined,
): number {
  if (value === undefined) return 0;
  if (field.type === "counter") {
    const n = typeof value === "number" && Number.isFinite(value) ? value : 0;
    return n * (field.points ?? 0);
  }
  if (field.type === "boolean") {
    return value === true ? (field.points ?? 0) : 0;
  }
  const opt = field.options?.find((o) => o.value === value);
  return opt?.points ?? 0;
}

export function computeMatchPoints(metrics: Record<string, MetricValue>): {
  auto: number;
  teleop: number;
  endgame: number;
  total: number;
} {
  let auto = 0;
  let teleop = 0;
  let endgame = 0;

  for (const section of matchSections) {
    let sectionPts = 0;
    for (const field of section.fields) {
      sectionPts += computeFieldPoints(field, metrics[field.key]);
    }
    if (section.key === "auto") auto = sectionPts;
    else if (section.key === "teleop") teleop = sectionPts;
    else endgame = sectionPts;
  }

  return { auto, teleop, endgame, total: auto + teleop + endgame };
}

const COMP_LEVEL_RANK: Record<CompLevel, number> = {
  pr: 0,
  qm: 1,
  ef: 2,
  qf: 3,
  sf: 4,
  f: 5,
};

export function computeMatchSortOrder(
  compLevel: CompLevel,
  setNumber: number,
  matchNumber: number,
): number {
  return COMP_LEVEL_RANK[compLevel] * 10000 + setNumber * 100 + matchNumber;
}

export function formatMatchLabel(
  compLevel: CompLevel,
  setNumber: number,
  matchNumber: number,
): string {
  switch (compLevel) {
    case "pr":
      return `P${matchNumber}`;
    case "qm":
      return `Q${matchNumber}`;
    case "ef":
      return `EF${setNumber}-${matchNumber}`;
    case "qf":
      return `QF${setNumber}-${matchNumber}`;
    case "sf":
      return `SF${setNumber}-${matchNumber}`;
    case "f":
      return setNumber > 1 ? `F${setNumber}-${matchNumber}` : `F${matchNumber}`;
  }
}
