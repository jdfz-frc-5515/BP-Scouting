import { useConvex, useMutation, useQuery } from "convex/react";
import { Pencil, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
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
          "Offline: note queued for auto-sync",
          "网络断开，笔记已加入队列，联网后自动同步",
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
            "Offline: note queued for auto-sync",
            "网络断开，笔记已加入队列，联网后自动同步",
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
    <div className="space-y-8">
      <section className="space-y-4 border-t border-border pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="bp-section-title text-foreground">
            {editingId
              ? tr(`Edit note: ${matchLabel}`, `编辑笔记: ${matchLabel}`)
              : tr(`Super notes: ${matchLabel}`, `全局观察笔记: ${matchLabel}`)}
          </h2>
          {draftRestored && !editingId && (
            <span className="text-[13px] font-medium text-amber-800 dark:text-bp-gold">
              {tr("Draft restored", "已恢复草稿")}
            </span>
          )}
        </div>

        <div className="space-y-2">
          <Label className="text-[13px] font-medium text-muted-foreground">
            {tr("Alliance scope", "观察范围")}
          </Label>
          <div
            role="group"
            aria-label={tr("Alliance scope", "观察范围")}
            className="bp-segmented flex w-full"
          >
            {(["red", "blue", "overall"] as const).map((side) => {
              const active = alliance === side;
              return (
                <button
                  key={side}
                  type="button"
                  data-active={active}
                  aria-pressed={active}
                  className="bp-segmented-item min-h-10 text-[13px]"
                  onClick={() => setAlliance(side)}
                >
                  <span
                    className={cn(
                      active && side === "red" && "font-semibold text-alliance-red",
                      active &&
                        side === "blue" &&
                        "font-semibold text-alliance-blue",
                    )}
                  >
                    {allianceLabel(side)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-[13px] font-medium text-muted-foreground">
            {tr("Focus teams (optional)", "重点关注队伍 (可选)")}
          </Label>
          <div className="flex flex-wrap gap-2">
            {matchTeams.map(({ teamNumber, side }) => {
              const active = focusTeams.includes(teamNumber);
              const is5515 = teamNumber === TEAM_NUMBER;
              return (
                <button
                  key={teamNumber}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleTeam(teamNumber)}
                  className={cn(
                    "min-h-9 rounded-md border px-3 text-[13px] font-medium tabular-nums transition-[color,background-color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2",
                    active
                      ? side === "red"
                        ? "border-alliance-red bg-alliance-red font-semibold text-white"
                        : "border-alliance-blue bg-alliance-blue font-semibold text-white"
                      : side === "red"
                        ? "border-alliance-red/40 bg-card text-alliance-red hover:bg-alliance-red/10"
                        : "border-alliance-blue/40 bg-card text-alliance-blue hover:bg-alliance-blue/10",
                    is5515 && "border-l-[3px] border-l-bp-gold",
                  )}
                >
                  {teamNumber}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <Label
            htmlFor="super-notes-input"
            className="text-[13px] font-medium text-muted-foreground"
          >
            {tr(
              "Strategy, defense, penalties, synergy",
              "战术配合、防守、犯规、协同",
            )}
          </Label>
          <Textarea
            id="super-notes-input"
            rows={3}
            className="text-[15px] md:text-[15px]"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={tr(
              "Record qualitative observations across the match",
              "记录本场联盟战略与定性观察",
            )}
          />
        </div>

        <div className="flex items-center gap-3">
          <Button
            type="button"
            className="h-11 flex-1 text-[15px] font-semibold"
            disabled={busy}
            onClick={() => void onSave()}
          >
            {busy
              ? tr("Saving...", "保存中...")
              : editingId
                ? tr("Update note", "更新笔记")
                : tr("Save note", "保存笔记")}
          </Button>
          {(editingId || notes || focusTeams.length > 0) && (
            <Button
              type="button"
              variant="ghost"
              className="h-11 px-4 text-[13px]"
              disabled={busy}
              onClick={resetForm}
            >
              {tr("Clear", "清空")}
            </Button>
          )}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="bp-section-title border-b border-border pb-3 text-foreground">
          {tr("Saved notes", "已保存笔记")}
        </h2>
        {!notesList ? (
          <Skeleton className="h-24 w-full" />
        ) : notesList.length === 0 ? (
          <p className="py-6 text-[15px] text-muted-foreground">
            {tr("No super notes for this match yet.", "本场暂无全局观察笔记。")}
          </p>
        ) : (
          <div className="divide-y divide-border border-b border-border">
            {notesList.map((n) => {
              const canModify =
                me !== null &&
                me !== undefined &&
                (me._id === n.authorId || me.role === "admin");
              return (
                <article key={n._id} className="space-y-2 py-4">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]">
                    <span
                      className={cn(
                        "font-semibold",
                        n.alliance === "red" && "text-alliance-red",
                        n.alliance === "blue" && "text-alliance-blue",
                        n.alliance === "overall" && "text-foreground",
                      )}
                    >
                      {allianceLabel(n.alliance)}
                    </span>
                    {n.focusTeams.length > 0 && (
                      <span className="text-muted-foreground tabular-nums">
                        {n.focusTeams.map((team, idx) => (
                          <span key={team}>
                            {idx > 0 ? ", " : ""}
                            <span
                              className={cn(
                                team === TEAM_NUMBER &&
                                  "rounded-sm bg-bp-gold/20 px-1 font-semibold text-foreground",
                              )}
                            >
                              {team}
                            </span>
                          </span>
                        ))}
                      </span>
                    )}
                    <span className="ml-auto text-muted-foreground tabular-nums">
                      {n.authorName},{" "}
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
                          className="size-8"
                          aria-label={tr("Edit note", "编辑笔记")}
                          onClick={() => {
                            setEditingId(n._id);
                            setAlliance(n.alliance);
                            setFocusTeams(n.focusTeams);
                            setNotes(n.notes);
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive hover:text-destructive"
                          aria-label={tr("Delete note", "删除笔记")}
                          onClick={() => void onDelete(n._id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                  <p className="max-w-[65ch] whitespace-pre-wrap text-[15px] leading-relaxed text-foreground">
                    {n.notes}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
