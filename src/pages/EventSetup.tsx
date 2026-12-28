import { useAction, useMutation, useQuery } from "convex/react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useI18n } from "@/lib/i18n";

function formatSyncTime(
  ts: number | undefined,
  lang: "en" | "zh",
): string {
  if (!ts) return lang === "zh" ? "尚未同步" : "Never";
  return new Date(ts).toLocaleString(lang === "zh" ? "zh-CN" : "en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function parseTeamNumber(value: string): number | null {
  const n = Number(value.trim());
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function EventSetup() {
  const { lang, tr } = useI18n();
  const me = useQuery(api.users.currentUser);
  const events = useQuery(api.events.listEvents);
  const authConfig = useQuery(
    api.users.authConfig,
    me?.role === "admin" ? {} : "skip",
  );
  const users = useQuery(api.users.listUsers, me?.role === "admin" ? {} : "skip");

  const importEvent = useAction(api.events.importEvent);
  const syncLiveStats = useAction(api.events.syncLiveStats);
  const addPracticeMatch = useMutation(api.matches.addPracticeMatch);
  const setActive = useMutation(api.events.setActiveEvent);
  const setRole = useMutation(api.users.setRole);

  const [eventKey, setEventKey] = useState("");
  const [importing, setImporting] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [matchNumber, setMatchNumber] = useState("");
  const [redInputs, setRedInputs] = useState<[string, string, string]>([
    "",
    "",
    "",
  ]);
  const [blueInputs, setBlueInputs] = useState<[string, string, string]>([
    "",
    "",
    "",
  ]);
  const [addingPractice, setAddingPractice] = useState(false);

  if (me && me.role !== "admin") {
    return (
      <p className="text-muted-foreground">
        {tr("Admins only.", "仅限管理员访问。")}
      </p>
    );
  }

  const activeEvent = events?.find((e) => e.isActive);

  return (
    <div className="space-y-6">
      {authConfig && !authConfig.inviteCodeConfigured && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-bp-gold/60 bg-bp-gold/15 p-3.5 text-sm"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-bp-gold" />
          <div className="space-y-1">
            <p className="font-semibold">
              {tr(
                "Using default fallback invite code (5515)",
                "当前正在使用默认备用邀请码 (5515)",
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {tr(
                "Set TEAM_INVITE_CODE in your Convex deployment env before regional day: ",
                "建议在正式比赛前于 Convex 环境变量中设置专属 TEAM_INVITE_CODE：",
              )}
              <code className="rounded bg-background/70 px-1 py-0.5">
                bunx convex env set TEAM_INVITE_CODE &lt;code&gt;
              </code>
            </p>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
            {tr(
              "Import event from The Blue Alliance",
              "从 The Blue Alliance 导入赛事",
            )}
          </CardTitle>
          <CardDescription>
            {tr(
              "Imports the team list and Practice/Qual/Playoff schedule. Re-importing updates in place.",
              "导入队伍名单以及练习赛/资格赛/淘汰赛赛程。重复导入会原地更新。",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={async (e) => {
              e.preventDefault();
              setImporting(true);
              try {
                const result = await importEvent({ eventKey: eventKey.trim() });
                toast.success(
                  tr(
                    `Imported ${result.name}: ${result.teamCount} teams, ${result.matchCount} matches (P:${result.practiceCount} Q:${result.qualCount} PO:${result.playoffCount})`,
                    `已导入 ${result.name}：${result.teamCount} 队，${result.matchCount} 场（练习:${result.practiceCount} 资格:${result.qualCount} 淘汰:${result.playoffCount}）`,
                  ),
                );
                setEventKey("");
              } catch (err) {
                toast.error(
                  err instanceof Error
                    ? err.message
                    : tr("Import failed", "导入失败"),
                );
              } finally {
                setImporting(false);
              }
            }}
          >
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="eventKey">{tr("TBA event key", "TBA 赛事代码")}</Label>
              <Input
                id="eventKey"
                placeholder="e.g. 2027casd"
                value={eventKey}
                onChange={(e) => setEventKey(e.target.value)}
                required
              />
            </div>
            <Button type="submit" className="h-9" disabled={importing}>
              {importing ? tr("Importing…", "导入中…") : tr("Import", "导入")}
            </Button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">
            {tr(
              "Requires TBA_API_KEY in Convex deployment env: ",
              "需在 Convex 部署环境中配置 TBA_API_KEY：",
            )}
            <code>bunx convex env set TBA_API_KEY …</code>
          </p>
        </CardContent>
      </Card>

      {activeEvent && (
        <Card>
          <CardHeader>
            <CardTitle>
              {tr("Live TBA + Statbotics Sync", "实时同步 TBA 与 Statbotics EPA")}
            </CardTitle>
            <CardDescription>
              {tr(
                `Refresh rankings, match scores, and EPA for ${activeEvent.name} (${activeEvent.key}).`,
                `更新 ${activeEvent.name}（${activeEvent.key}）的排名、比分与 EPA。`,
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5 text-xs text-muted-foreground">
              <p>
                {tr("Last TBA sync:", "上次 TBA 同步：")}{" "}
                <span className="font-medium text-foreground">
                  {formatSyncTime(activeEvent.lastTbaSyncAt, lang)}
                </span>
              </p>
              <p>
                {tr("Last Statbotics EPA sync:", "上次 EPA 同步：")}{" "}
                <span className="font-medium text-foreground">
                  {formatSyncTime(activeEvent.lastStatboticsSyncAt, lang)}
                </span>
              </p>
            </div>
            <Button
              type="button"
              disabled={syncing}
              className="gap-2"
              onClick={async () => {
                setSyncing(true);
                try {
                  const res = await syncLiveStats({ eventId: activeEvent._id });
                  toast.success(
                    tr(
                      `Synced: ${res.rankingsUpdated} ranks, ${res.scoresUpdated} scores, ${res.epaUpdated} EPA`,
                      `已同步：${res.rankingsUpdated} 条排名、${res.scoresUpdated} 场比分、${res.epaUpdated} 条 EPA`,
                    ),
                  );
                  for (const warning of res.warnings) {
                    toast.warning(warning);
                  }
                } catch (err) {
                  toast.error(
                    err instanceof Error
                      ? err.message
                      : tr("Sync failed", "同步失败"),
                  );
                } finally {
                  setSyncing(false);
                }
              }}
            >
              <RefreshCw
                className={syncing ? "size-4 animate-spin" : "size-4"}
              />
              {syncing
                ? tr("Syncing…", "同步中…")
                : tr("Sync Live TBA + Statbotics EPA", "一键同步 TBA + EPA")}
            </Button>
          </CardContent>
        </Card>
      )}

      {activeEvent && (
        <Card>
          <CardHeader>
            <CardTitle>{tr("Add Practice Match", "手动添加练习赛")}</CardTitle>
            <CardDescription>
              {tr(
                "Use on practice day when TBA does not publish practice schedules.",
                "练习日 TBA 没有发布赛程时，可在此手动录入练习赛。",
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const num = parseTeamNumber(matchNumber);
                const red = redInputs.map(parseTeamNumber);
                const blue = blueInputs.map(parseTeamNumber);
                if (
                  num === null ||
                  red.some((t) => t === null) ||
                  blue.some((t) => t === null)
                ) {
                  toast.error(
                    tr(
                      "Enter valid positive integers for match # and all 6 teams.",
                      "请填写有效的正整数场次和 6 支队伍编号。",
                    ),
                  );
                  return;
                }
                setAddingPractice(true);
                try {
                  await addPracticeMatch({
                    eventId: activeEvent._id,
                    matchNumber: num,
                    redTeams: red as number[],
                    blueTeams: blue as number[],
                  });
                  toast.success(
                    tr(
                      `Added practice match P${num}`,
                      `已添加练习赛 P${num}`,
                    ),
                  );
                  setMatchNumber("");
                  setRedInputs(["", "", ""]);
                  setBlueInputs(["", "", ""]);
                } catch (err) {
                  toast.error(
                    err instanceof Error
                      ? err.message
                      : tr("Could not add practice match", "添加练习赛失败"),
                  );
                } finally {
                  setAddingPractice(false);
                }
              }}
            >
              <div className="max-w-36 space-y-1.5">
                <Label htmlFor="practiceMatchNumber">
                  {tr("Practice #", "练习赛场次")}
                </Label>
                <Input
                  id="practiceMatchNumber"
                  inputMode="numeric"
                  placeholder="1"
                  value={matchNumber}
                  onChange={(e) => setMatchNumber(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-red-600 dark:text-red-400">
                    {tr("Red Alliance", "红方联盟")}
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {redInputs.map((val, idx) => (
                      <Input
                        key={`red-${idx}`}
                        inputMode="numeric"
                        aria-label={tr(`Red ${idx + 1}`, `红方 ${idx + 1}`)}
                        placeholder={`R${idx + 1}`}
                        value={val}
                        onChange={(e) => {
                          const next: [string, string, string] = [...redInputs];
                          next[idx] = e.target.value;
                          setRedInputs(next);
                        }}
                        required
                      />
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-blue-600 dark:text-blue-400">
                    {tr("Blue Alliance", "蓝方联盟")}
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {blueInputs.map((val, idx) => (
                      <Input
                        key={`blue-${idx}`}
                        inputMode="numeric"
                        aria-label={tr(`Blue ${idx + 1}`, `蓝方 ${idx + 1}`)}
                        placeholder={`B${idx + 1}`}
                        value={val}
                        onChange={(e) => {
                          const next: [string, string, string] = [...blueInputs];
                          next[idx] = e.target.value;
                          setBlueInputs(next);
                        }}
                        required
                      />
                    ))}
                  </div>
                </div>
              </div>

              <Button type="submit" disabled={addingPractice}>
                {addingPractice
                  ? tr("Adding…", "添加中…")
                  : tr("Add practice match", "添加练习赛")}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{tr("Events", "赛事列表")}</CardTitle>
          <CardDescription>
            {tr(
              "The active event is what every page scopes to.",
              "所有页面都会自动切换到当前激活赛事。",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {events?.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {tr("Nothing imported yet.", "尚未导入任何赛事。")}
            </p>
          )}
          {events?.map((e) => (
            <div
              key={e._id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
            >
              <div>
                <span className="font-medium">{e.name}</span>{" "}
                <span className="text-sm text-muted-foreground">{e.key}</span>
              </div>
              {e.isActive ? (
                <Badge>{tr("Active", "当前")}</Badge>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void setActive({ eventId: e._id })}
                >
                  {tr("Make active", "设为当前")}
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tr("Scouts", "队员与权限")}</CardTitle>
          <CardDescription>
            {tr(
              "First account created became admin. Promote co-admins here.",
              "首个注册账号自动成为管理员，可在此提升或降级其他账号。",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <Separator className="mb-2" />
          {users?.map((u) => (
            <div
              key={u._id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
            >
              <div className="min-w-0">
                <span className="font-medium">{u.name ?? u.email}</span>{" "}
                <span className="text-sm text-muted-foreground">{u.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={u.role === "admin" ? "default" : "secondary"}>
                  {u.role === "admin"
                    ? tr("admin", "管理员")
                    : tr("scout", "侦察员")}
                </Badge>
                {u._id !== me?._id && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void setRole({
                        userId: u._id,
                        role: u.role === "admin" ? "scout" : "admin",
                      })
                    }
                  >
                    {u.role === "admin"
                      ? tr("Demote", "降级")
                      : tr("Promote", "设为管理员")}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
