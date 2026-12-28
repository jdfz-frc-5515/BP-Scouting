import { describe, expect, test } from "bun:test";
import { allMatchFields, pitFields } from "../convex/gameConfig";
import { computeTeamStats } from "../convex/lib/analytics";
import {
  buildMatchReportsCsv,
  buildPitReportsCsv,
  buildTeamsSummaryCsv,
} from "../src/lib/csvExport";

describe("csvExport", () => {
  test("buildTeamsSummaryCsv prepends UTF-8 BOM, escapes RFC 4180 + Chinese, and keeps negatives numeric", () => {
    const stats = computeTeamStats([
      {
        matchKey: "2027test_qm1",
        compLevel: "qm",
        matchNumber: 1,
        sortOrder: 10101,
        alliance: "blue",
        claimRole: "primary",
        status: "submitted",
        metrics: {
          autoLeave: true,
          autoPrimary: 2,
          autoSecondary: 0,
          teleopPrimary: 5,
          teleopSecondary: 1,
          teleopMisses: 1,
          endgameClimb: "high",
        },
        playedDefense: true,
        driverRating: 8,
        defenseRating: 7,
        tags: ["high_cycle", "broke_down"],
        updatedAt: 1000,
      },
    ]);

    const csv = buildTeamsSummaryCsv([
      {
        number: 5515,
        nickname: '蓝电力量, "Blue Power"',
        city: "San Jose\nCA",
        stateProv: "CA",
        country: "USA",
        tbaRank: 1,
        tbaWins: 10,
        tbaLosses: 1,
        tbaTies: 0,
        tbaRankingScore: 3.4,
        epaTotal: -2.5,
        epaAuto: 10,
        epaTeleop: 20,
        epaEndgame: 6,
        tier: "Tier 1",
        pitScouted: true,
        stats,
      },
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"蓝电力量, ""Blue Power"""');
    expect(csv).toContain('"San Jose\nCA"');
    // Numeric negative EPA stays numeric (not formula-prefixed).
    expect(csv).toContain(",-2.5,10,20,6,");
    expect(csv).toContain(",100,8,7,100,1");
  });

  test("buildMatchReportsCsv expands gameConfig match fields, computes points, and guards formulas", () => {
    const csv = buildMatchReportsCsv([
      {
        matchKey: "2027test_qm2",
        compLevel: "qm",
        matchNumber: 2,
        teamNumber: 5515,
        alliance: "red",
        claimRole: "primary",
        status: "submitted",
        scoutName: "Alice",
        metrics: {
          autoLeave: true,
          autoPrimary: 1,
          autoSecondary: 1,
          teleopPrimary: 3,
          teleopSecondary: 2,
          teleopMisses: 0,
          endgameClimb: "low",
        },
        playedDefense: false,
        driverRating: 9,
        tags: ["fast", "accurate"],
        autoNotes: "=SUM(A1:A2)",
        teleopNotes: "稳健, 快速\r\n得分",
        endgameNotes: "稳稳挂高杆",
        updatedAt: Date.UTC(2027, 2, 10, 12, 0, 0),
      },
      {
        matchKey: "2027test_qm3",
        compLevel: "qm",
        matchNumber: 3,
        teamNumber: 5515,
        alliance: "blue",
        claimRole: "primary",
        status: "submitted",
        scoutName: "Bob",
        metrics: {
          autoLeave: false,
          autoPrimary: 0,
          autoSecondary: 0,
          teleopPrimary: 1,
          teleopSecondary: 0,
          teleopMisses: 0,
          endgameClimb: "none",
        },
        playedDefense: false,
        driverRating: 5,
        tags: [],
        autoNotes: "",
        teleopNotes: "",
        updatedAt: Date.UTC(2027, 2, 10, 12, 10, 0),
      },
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    const headers = lines[0].split(",");
    for (const field of allMatchFields) {
      expect(headers).toContain(field.key);
    }
    expect(headers).toContain("Endgame Notes");
    // Auto: 3 + 6 + 4 = 13; Teleop: 12 + 4 = 16; Endgame: 6; Total: 35.
    expect(csv).toContain(",13,16,6,35,");
    expect(csv).toContain("'=SUM(A1:A2)");
    expect(csv).toContain('"稳健, 快速\r\n得分"');
    expect(csv).toContain("稳稳挂高杆");
    expect(csv).toContain("fast; accurate");
    // Omitted endgameNotes exports cleanly as empty string before ISO timestamp.
    expect(lines[lines.length - 1] ?? "").toEndWith(",,2027-03-10T12:10:00.000Z");
  });

  test("buildPitReportsCsv expands gameConfig pit fields dynamically", () => {
    const csv = buildPitReportsCsv([
      {
        teamNumber: 5515,
        scoutName: "Bob",
        photoStorageId: "storage123",
        answers: {
          drivetrain: "swerve",
          intakeType: "both",
          scoringCapability: "both",
          maxClimb: "high",
          gamePieceCapacity: 2,
          autoRoutesCount: 4,
          hasVision: true,
          weightLbs: 118,
        },
        notes: "全向舵轮, 视觉校准",
        updatedAt: Date.UTC(2027, 2, 10, 9, 0, 0),
      },
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    const [headerLine] = csv.slice(1).split("\r\n");
    const headers = headerLine.split(",");
    for (const field of pitFields) {
      expect(headers).toContain(field.key);
    }
    expect(csv).toContain('"全向舵轮, 视觉校准"');
    expect(csv).toContain(",true,swerve,both,both,high,2,4,true,118,");
  });

  test("empty inputs emit BOM + header line only", () => {
    const teamsCsv = buildTeamsSummaryCsv([]);
    const matchesCsv = buildMatchReportsCsv([]);
    const pitCsv = buildPitReportsCsv([]);

    for (const csv of [teamsCsv, matchesCsv, pitCsv]) {
      expect(csv.startsWith("\uFEFF")).toBe(true);
      expect(csv.slice(1).split("\r\n")).toHaveLength(1);
    }
  });
});
