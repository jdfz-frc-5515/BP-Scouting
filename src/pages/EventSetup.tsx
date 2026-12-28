import { useAction, useMutation, useQuery } from "convex/react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
      <p className="text-[0.9375rem] text-muted-foreground">
        {tr("Admins only.", "仅限管理员访问。")}
      </p>
    );
  }

  const activeEvent = events?.find((e) => e.isActive);

  return (
    <div className="space-y-10">
      <header>
        <h1 className="font-display text-[clamp(1.75rem,3vw,2.35rem)] leading-[1.1] font-bold tracking-[-0.03em] text-foreground">
          {tr("Event setup", "赛事设置")}
        </h1>
        <p className="mt-1.5 text-[0.8125rem] text-muted-foreground">
          {tr(
            "Manage TBA imports, live stat sync, practice matches, and scout roles.",
            "管理 TBA 赛事导入、实时数据同步、练习赛录入与队员权限。",
          )}
        </p>
      </header>

      {authConfig && !authConfig.inviteCodeConfigured && (
        <div
          role="alert"
          className="flex items-start gap-3 border-l-2 border-l-bp-gold bg-bp-gold/10 px-4 py-3.5 text-[0.8125rem]"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-bp-gold-on-dark" />
          <div className="space-y-1">
            <p className="font-semibold text-foreground">
              {tr(
                "Using default fallback invite code (5515)",
                "当前正在使用默认备用邀请码 (5515)",
              )}
            </p>
            <p className="text-muted-foreground">
              {tr(
                "Set TEAM_INVITE_CODE in your Convex deployment env before regional day: ",
                "建议在正式比赛前于 Convex 环境变量中设置专属 TEAM_INVITE_CODE：",
              )}
              <code className="rounded bg-secondary px-1.5 py-0.5 font-sans font-medium text-foreground">
                bunx convex env set TEAM_INVITE_CODE &lt;code&gt;
              </code>
            </p>
          </div>
        </div>
      )}

      <section className="grid gap-5 border-t border-border pt-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="bp-section-title text-foreground">
            {tr("Import TBA event", "导入 TBA 赛事")}
          </h2>
          <p className="mt-1.5 max-w-[38ch] text-[0.8125rem] text-muted-foreground">
            {tr(
              "Imports the team list and practice, qual, and playoff schedules. Re-importing updates in place.",
              "导入队伍名单以及练习赛、资格赛和淘汰赛赛程。重复导入会原地更新。",
            )}
          </p>
        </div>
        <div className="lg:col-span-8">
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
              <Label htmlFor="eventKey" className="text-[0.8125rem]">
                {tr("TBA event key", "TBA 赛事代码")}
              </Label>
              <Input
                id="eventKey"
                className="h-9 text-[0.9375rem]"
                placeholder="e.g. 2027casd"
                value={eventKey}
                onChange={(e) => setEventKey(e.target.value)}
                required
              />
            </div>
            <Button
              type="submit"
              className="h-9 px-4 text-[0.8125rem]"
              disabled={importing}
            >
              {importing ? tr("Importing...", "导入中...") : tr("Import", "导入")}
            </Button>
          </form>
          <p className="mt-2.5 text-[0.8125rem] text-muted-foreground">
            {tr(
              "Requires TBA_API_KEY in Convex deployment env: ",
              "需在 Convex 部署环境中配置 TBA_API_KEY：",
            )}
            <code className="rounded bg-secondary px-1.5 py-0.5 font-sans font-medium text-foreground">
              bunx convex env set TBA_API_KEY &lt;key&gt;
            </code>
          </p>
        </div>
      </section>

      {activeEvent && (
        <section className="grid gap-5 border-t border-border pt-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="bp-section-title text-foreground">
              {tr("Live TBA and EPA sync", "实时 TBA 与 EPA 同步")}
            </h2>
            <p className="mt-1.5 max-w-[38ch] text-[0.8125rem] text-muted-foreground">
              {tr(
                `Refresh rankings, match scores, and Statbotics EPA for ${activeEvent.name} (${activeEvent.key}).`,
                `更新 ${activeEvent.name}（${activeEvent.key}）的排名、比分与 Statbotics EPA。`,
              )}
            </p>
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between lg:col-span-8">
            <div className="space-y-1 text-[0.8125rem] text-muted-foreground tabular-nums">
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
              className="h-9 gap-2 px-4 text-[0.8125rem]"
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
                ? tr("Syncing...", "同步中...")
                : tr("Sync live stats", "一键同步数据")}
            </Button>
          </div>
        </section>
      )}

      {activeEvent && (
        <section className="grid gap-5 border-t border-border pt-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="bp-section-title text-foreground">
              {tr("Add practice match", "手动添加练习赛")}
            </h2>
            <p className="mt-1.5 max-w-[38ch] text-[0.8125rem] text-muted-foreground">
              {tr(
                "Use on practice day when TBA does not publish practice schedules.",
                "练习日 TBA 没有发布赛程时，可在此手动录入练习赛。",
              )}
            </p>
          </div>
          <div className="lg:col-span-8">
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
                <Label htmlFor="practiceMatchNumber" className="text-[0.8125rem]">
                  {tr("Practice #", "练习赛场次")}
                </Label>
                <Input
                  id="practiceMatchNumber"
                  inputMode="numeric"
                  className="h-9 text-[0.9375rem] tabular-nums"
                  placeholder="1"
                  value={matchNumber}
                  onChange={(e) => setMatchNumber(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-[0.8125rem] font-semibold text-alliance-red">
                    {tr("Red alliance", "红方联盟")}
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {redInputs.map((val, idx) => (
                      <Input
                        key={`red-${idx}`}
                        inputMode="numeric"
                        className="h-9 text-[0.9375rem] tabular-nums"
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
                  <Label className="text-[0.8125rem] font-semibold text-alliance-blue">
                    {tr("Blue alliance", "蓝方联盟")}
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {blueInputs.map((val, idx) => (
                      <Input
                        key={`blue-${idx}`}
                        inputMode="numeric"
                        className="h-9 text-[0.9375rem] tabular-nums"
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

              <Button
                type="submit"
                className="h-9 px-4 text-[0.8125rem]"
                disabled={addingPractice}
              >
                {addingPractice
                  ? tr("Adding...", "添加中...")
                  : tr("Add practice match", "添加练习赛")}
              </Button>
            </form>
          </div>
        </section>
      )}

      <section className="grid gap-5 border-t border-border pt-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="bp-section-title text-foreground">
            {tr("Events", "赛事列表")}
          </h2>
          <p className="mt-1.5 max-w-[38ch] text-[0.8125rem] text-muted-foreground">
            {tr(
              "The active event is what every page scopes to.",
              "所有页面都会自动切换到当前激活赛事。",
            )}
          </p>
        </div>
        <div className="lg:col-span-8">
          {events?.length === 0 ? (
            <p className="border-t border-b border-border py-4 text-[0.8125rem] text-muted-foreground">
              {tr("Nothing imported yet.", "尚未导入任何赛事。")}
            </p>
          ) : (
            <div className="divide-y divide-border border-t border-b border-border">
              {events?.map((e) => (
                <div
                  key={e._id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[0.9375rem] font-medium text-foreground">
                      {e.name}
                    </p>
                    <p className="text-[0.8125rem] text-muted-foreground tabular-nums">
                      {e.key}
                    </p>
                  </div>
                  {e.isActive ? (
                    <span className="text-[0.8125rem] font-semibold text-primary">
                      {tr("Active", "当前")}
                    </span>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 px-3 text-[0.8125rem]"
                      onClick={() => void setActive({ eventId: e._id })}
                    >
                      {tr("Make active", "设为当前")}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="grid gap-5 border-t border-border pt-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="bp-section-title text-foreground">
            {tr("Scouts", "队员与权限")}
          </h2>
          <p className="mt-1.5 max-w-[38ch] text-[0.8125rem] text-muted-foreground">
            {tr(
              "The first account created became admin. Promote co-admins here.",
              "首个注册账号自动成为管理员，可在此提升或降级其他账号。",
            )}
          </p>
        </div>
        <div className="lg:col-span-8">
          <div className="divide-y divide-border border-t border-b border-border">
            {users?.map((u) => (
              <div
                key={u._id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-[0.9375rem] font-medium text-foreground">
                    {u.name ?? u.email}
                  </p>
                  <p className="truncate text-[0.8125rem] text-muted-foreground">
                    {u.email}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span
                    className={
                      u.role === "admin"
                        ? "text-[0.8125rem] font-semibold text-primary"
                        : "text-[0.8125rem] text-muted-foreground"
                    }
                  >
                    {u.role === "admin"
                      ? tr("Admin", "管理员")
                      : tr("Scout", "侦察员")}
                  </span>
                  {u._id !== me?._id && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 px-3 text-[0.8125rem]"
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
          </div>
        </div>
      </section>
    </div>
  );
}
