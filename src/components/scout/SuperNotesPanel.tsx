import { useConvex, useMutation, useQuery } from "convex/react";
import { Pencil, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { TEAM_NUMBER } from "@/config/gameConfig";
import {
  clearDraft,
  enqueueRetry,
  loadDraft,
  saveDraft,
} from "@/lib/draftQueue";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type SuperAlliance = "red" | "blue" | "overall";

type SuperDraft = {
  alliance: SuperAlliance;
  focusTeams: number[];
  notes: string;
};

function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (!(err instanceof Error)) return false;
  return /network|fetch|offline|timeout|connection|disconnect|socket/i.test(
    err.message,
  );
}

export function SuperNotesPanel({
  eventId,
  matchKey,
  redTeams,
  blueTeams,
  matchLabel,
}: {
  eventId: Id<"events">;
  matchKey: string;
  redTeams: number[];
  blueTeams: number[];
  matchLabel: string;
}) {
  return (
    <SuperNotesInner
      key={`${eventId}:${matchKey}`}
      eventId={eventId}
      matchKey={matchKey}
      redTeams={redTeams}
      blueTeams={blueTeams}
      matchLabel={matchLabel}
    />
  );
}

function SuperNotesInner({
  eventId,
  matchKey,
  redTeams,
  blueTeams,
  matchLabel,
}: {
  eventId: Id<"events">;
  matchKey: string;
  redTeams: number[];
  blueTeams: number[];
  matchLabel: string;
}) {
  const { tr } = useI18n();
  const convex = useConvex();
  const me = useQuery(api.users.currentUser);
  const notesList = useQuery(api.superNotes.listByMatch, { eventId, matchKey });
  const saveNote = useMutation(api.superNotes.saveNote);
  const deleteNote = useMutation(api.superNotes.deleteNote);

  const draftKey = `bp:draft:super:${eventId}:${matchKey}`;
  const [initialDraft] = useState(() => loadDraft<SuperDraft>(draftKey));
  const [alliance, setAlliance] = useState<SuperAlliance>(
    initialDraft?.data.alliance ?? "overall",
  );
  const [focusTeams, setFocusTeams] = useState<number[]>(
    initialDraft?.data.focusTeams ?? [],
  );
  const [notes, setNotes] = useState(initialDraft?.data.notes ?? "");
  const [draftRestored, setDraftRestored] = useState(initialDraft !== null);
  const [editingId, setEditingId] = useState<Id<"superNotes"> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (editingId !== null) return;
    if (!notes.trim() && focusTeams.length === 0 && alliance === "overall") {
      clearDraft(draftKey);
      return;
    }
    saveDraft<SuperDraft>(draftKey, { alliance, focusTeams, notes });
  }, [alliance, focusTeams, notes, editingId, draftKey]);

  const toggleTeam = (teamNumber: number) => {
    setFocusTeams((prev) =>
      prev.includes(teamNumber)
        ? prev.filter((t) => t !== teamNumber)
        : [...prev, teamNumber],
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setAlliance("overall");
    setFocusTeams([]);
    setNotes("");
    setDraftRestored(false);
    clearDraft(draftKey);
  };

  const allianceLabel = (value: SuperAlliance) => {
    if (value === "red") return tr("Red", "红方");
    if (value === "blue") return tr("Blue", "蓝方");
    return tr("Overall", "全局");
  };

  const onSave = async () => {
    const trimmed = notes.trim();
    if (!trimmed) {
      toast.error(tr("Write a note before saving", "请先输入笔记内容"));
      return;
    }
    const payload = {
      eventId,
      matchKey,
      alliance,
      focusTeams,
      notes: trimmed,
      ...(editingId ? { noteId: editingId } : {}),
    };
    const isOffline =
      (typeof navigator !== "undefined" && !navigator.onLine) ||
      !convex.connectionState().isWebSocketConnected;
    if (isOffline) {
      enqueueRetry({
        kind: "superNote",
        label: `${matchLabel} · ${allianceLabel(alliance)}`,
        payload,
      });
      resetForm();
      toast.warning(
        tr(
          "Offline — note queued for auto-sync",
          "网络断开 — 笔记已加入队列，联网后自动同步",
        ),
      );
      return;
    }
    setBusy(true);
    try {
      await saveNote(payload);
      toast.success(
        editingId
          ? tr("Super note updated", "观察笔记已更新")
          : tr("Super note saved", "观察笔记已保存"),
      );
      resetForm();
    } catch (err) {
      if (isNetworkError(err)) {
        enqueueRetry({
          kind: "superNote",
          label: `${matchLabel} · ${allianceLabel(alliance)}`,
          payload,
        });
        resetForm();
        toast.warning(
          tr(
            "Offline — note queued for auto-sync",
            "网络断开 — 笔记已加入队列，联网后自动同步",
          ),
        );
      } else {
        toast.error(
          err instanceof Error ? err.message : tr("Save failed", "保存失败"),
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (noteId: Id<"superNotes">) => {
    try {
      await deleteNote({ noteId });
      if (editingId === noteId) resetForm();
      toast.success(tr("Note deleted", "笔记已删除"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Delete failed", "删除失败"),
      );
    }
  };

  const matchTeams = [
    ...redTeams.map((t) => ({ teamNumber: t, side: "red" as const })),
    ...blueTeams.map((t) => ({ teamNumber: t, side: "blue" as const })),
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">
              {editingId
                ? tr(`Edit note · ${matchLabel}`, `编辑笔记 · ${matchLabel}`)
                : tr(`Super notes · ${matchLabel}`, `全局观察笔记 · ${matchLabel}`)}
            </CardTitle>
            {draftRestored && !editingId && (
              <Badge variant="outline" className="text-xs">
                {tr("Draft restored", "已恢复草稿")}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              {tr("Alliance scope", "观察范围")}
            </Label>
            <div className="grid grid-cols-3 gap-2">
              {(["red", "blue", "overall"] as const).map((side) => (
                <Button
                  key={side}
                  type="button"
                  size="sm"
                  variant={alliance === side ? "default" : "outline"}
                  className={cn(
                    alliance === side &&
                      side === "red" &&
                      "bg-red-600 text-white hover:bg-red-700",
                    alliance === side &&
                      side === "blue" &&
                      "bg-blue-600 text-white hover:bg-blue-700",
                  )}
                  onClick={() => setAlliance(side)}
                >
                  {allianceLabel(side)}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              {tr("Focus teams (optional)", "重点关注队伍（可选）")}
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {matchTeams.map(({ teamNumber, side }) => {
                const active = focusTeams.includes(teamNumber);
                const is5515 = teamNumber === TEAM_NUMBER;
                return (
                  <Button
                    key={teamNumber}
                    type="button"
                    size="sm"
                    variant={active ? "default" : "outline"}
                    onClick={() => toggleTeam(teamNumber)}
                    className={cn(
                      "h-8 px-2.5 tabular-nums",
                      !active && side === "red" && "border-red-500/40 text-red-700 dark:text-red-400",
                      !active && side === "blue" && "border-blue-500/40 text-blue-700 dark:text-blue-400",
                      is5515 && "ring-1 ring-bp-gold",
                    )}
                  >
                    {teamNumber}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="super-notes-input" className="text-xs text-muted-foreground">
              {tr("Strategy, defense, penalties, synergy…", "战术配合、防守、犯规、协同…")}
            </Label>
            <Textarea
              id="super-notes-input"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tr(
                "Record qualitative observations across the match",
                "记录本场联盟战略与定性观察",
              )}
            />
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              className="flex-1"
              disabled={busy}
              onClick={() => void onSave()}
            >
              {busy
                ? tr("Saving…", "保存中…")
                : editingId
                  ? tr("Update note", "更新笔记")
                  : tr("Save note", "保存笔记")}
            </Button>
            {(editingId || notes || focusTeams.length > 0) && (
              <Button type="button" variant="outline" disabled={busy} onClick={resetForm}>
                {tr("Clear", "清空")}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-2">
        {!notesList ? (
          <Skeleton className="h-24 w-full" />
        ) : notesList.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground">
            {tr("No super notes for this match yet.", "本场暂无全局观察笔记。")}
          </p>
        ) : (
          notesList.map((n) => {
            const canModify =
              me !== null &&
              me !== undefined &&
              (me._id === n.authorId || me.role === "admin");
            return (
              <Card key={n._id} className="py-3">
                <CardContent className="space-y-2 px-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className={cn(
                        n.alliance === "red" && "border-red-500/50 text-red-700 dark:text-red-400",
                        n.alliance === "blue" && "border-blue-500/50 text-blue-700 dark:text-blue-400",
                      )}
                    >
                      {allianceLabel(n.alliance)}
                    </Badge>
                    {n.focusTeams.map((team) => (
                      <Badge
                        key={team}
                        variant={team === TEAM_NUMBER ? "default" : "secondary"}
                        className="tabular-nums"
                      >
                        {team}
                      </Badge>
                    ))}
                    <span className="ml-auto text-xs text-muted-foreground">
                      {n.authorName} ·{" "}
                      {new Date(n.updatedAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {canModify && (
                      <div className="flex items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          aria-label={tr("Edit note", "编辑笔记")}
                          onClick={() => {
                            setEditingId(n._id);
                            setAlliance(n.alliance);
                            setFocusTeams(n.focusTeams);
                            setNotes(n.notes);
                          }}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7 text-destructive hover:text-destructive"
                          aria-label={tr("Delete note", "删除笔记")}
                          onClick={() => void onDelete(n._id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap text-sm">{n.notes}</p>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
