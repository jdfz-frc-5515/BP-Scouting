import { useConvex, useMutation, useQuery } from "convex/react";
import { ArrowLeft, Camera } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { FieldInput } from "@/components/scout/Stepper";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  TEAM_NUMBER,
  defaultPitAnswers,
  pitFields,
  type MetricValue,
} from "@/config/gameConfig";
import {
  clearDraft,
  enqueueRetry,
  loadDraft,
  saveDraft,
} from "@/lib/draftQueue";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { cn } from "@/lib/utils";

type PitDraft = {
  answers: Record<string, MetricValue>;
  notes: string;
};

type ExistingPit = {
  answers: Record<string, MetricValue>;
  notes: string;
  photoUrl: string | null;
} | null;

function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (!(err instanceof Error)) return false;
  return /network|fetch|offline|timeout|connection|disconnect|socket/i.test(
    err.message,
  );
}

function baseState(existing: ExistingPit): PitDraft {
  if (!existing) return { answers: defaultPitAnswers(), notes: "" };
  return {
    answers: { ...defaultPitAnswers(), ...existing.answers },
    notes: existing.notes,
  };
}

function PitFormInner({
  eventId,
  teamNumber,
  existing,
}: {
  eventId: Id<"events">;
  teamNumber: number;
  existing: ExistingPit;
}) {
  const { tr } = useI18n();
  const convex = useConvex();
  const navigate = useNavigate();
  const generateUploadUrl = useMutation(api.pit.generateUploadUrl);
  const submit = useMutation(api.pit.submitReport);
  const draftKey = `bp:draft:pit:${eventId}:${teamNumber}`;

  const [restoredState] = useState(() => {
    const saved = loadDraft<PitDraft>(draftKey);
    if (!saved) return { data: baseState(existing), fromDraft: false };
    return {
      data: {
        answers: { ...defaultPitAnswers(), ...saved.data.answers },
        notes: saved.data.notes,
      },
      fromDraft: true,
    };
  });

  const [answers, setAnswers] = useState<Record<string, MetricValue>>(
    restoredState.data.answers,
  );
  const [notes, setNotes] = useState(restoredState.data.notes);
  const [fromDraft, setFromDraft] = useState(restoredState.fromDraft);
  const [photo, setPhoto] = useState<File | null>(null);
  const photoPreviewUrl = useMemo(
    () => (photo ? URL.createObjectURL(photo) : null),
    [photo],
  );
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const dirty = useRef(false);

  useEffect(() => {
    if (!dirty.current) return;
    saveDraft<PitDraft>(draftKey, { answers, notes });
  }, [draftKey, answers, notes]);

  useEffect(() => {
    if (!photoPreviewUrl) return;
    return () => URL.revokeObjectURL(photoPreviewUrl);
  }, [photoPreviewUrl]);

  const resetToSaved = () => {
    const base = baseState(existing);
    dirty.current = false;
    setAnswers(base.answers);
    setNotes(base.notes);
    setFromDraft(false);
    clearDraft(draftKey);
  };

  const enqueueOffline = (
    photoStorageId: Id<"_storage"> | undefined,
    photoDropped: boolean,
  ) => {
    enqueueRetry({
      kind: "pit",
      label: `Pit · ${teamNumber}`,
      payload: {
        eventId,
        teamNumber,
        answers,
        ...(photoStorageId ? { photoStorageId } : {}),
        notes,
      },
    });
    clearDraft(draftKey);
    if (photoDropped) {
      toast.warning(
        tr(
          "Saved offline to retry queue — photo could not upload and must be re-uploaded when online.",
          "已加入离线待同步队列 — 照片未能上传，请联网后重新上传。",
        ),
        { duration: 6000 },
      );
    } else {
      toast.warning(
        tr(
          "Offline — pit report queued for auto-sync",
          "网络断开 — 维修区报告已加入队列，联网后自动同步",
        ),
      );
    }
    void navigate("/pit");
  };

  const save = async () => {
    const isOffline =
      (typeof navigator !== "undefined" && !navigator.onLine) ||
      !convex.connectionState().isWebSocketConnected;
    if (isOffline) {
      enqueueOffline(undefined, Boolean(photo));
      return;
    }
    setSaving(true);
    let photoStorageId: Id<"_storage"> | undefined;
    try {
      if (photo) {
        try {
          const uploadUrl = await generateUploadUrl({});
          const res = await fetch(uploadUrl, {
            method: "POST",
            headers: { "Content-Type": photo.type || "image/jpeg" },
            body: photo,
          });
          if (!res.ok) throw new Error("Photo upload failed");
          const { storageId } = (await res.json()) as {
            storageId: Id<"_storage">;
          };
          photoStorageId = storageId;
        } catch (err) {
          if (isNetworkError(err)) {
            enqueueOffline(undefined, true);
            return;
          }
          throw err;
        }
      }

      await submit({
        eventId,
        teamNumber,
        answers,
        ...(photoStorageId ? { photoStorageId } : {}),
        notes,
      });
      clearDraft(draftKey);
      toast.success(
        tr(
          `Pit report saved for ${teamNumber}`,
          `已保存 ${teamNumber} 的维修区报告`,
        ),
      );
      void navigate("/pit");
    } catch (err) {
      if (isNetworkError(err)) {
        enqueueOffline(photoStorageId, Boolean(photo && !photoStorageId));
      } else {
        toast.error(
          err instanceof Error ? err.message : tr("Save failed", "保存失败"),
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const displayPhoto = photoPreviewUrl ?? existing?.photoUrl ?? null;

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="space-y-2">
        <Button
          nativeButton={false}
          variant="ghost"
          size="sm"
          className="gap-1 px-2"
          render={<Link to="/pit" />}
        >
          <ArrowLeft className="size-4" />
          {tr("Pit grid", "维修区列表")}
        </Button>
        <div>
          <h1
            className={cn(
              "text-lg font-bold tabular-nums",
              teamNumber === TEAM_NUMBER && "text-primary",
            )}
          >
            {tr(`Pit · Team ${teamNumber}`, `维修区 · ${teamNumber}`)}
          </h1>
          {existing && (
            <p className="text-sm text-muted-foreground">
              {tr(
                "Already scouted — saving updates the existing report.",
                "已有记录 — 保存将更新现有报告。",
              )}
            </p>
          )}
        </div>
      </div>

      {fromDraft && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-bp-gold/50 bg-bp-gold/10 px-3 py-2 text-xs">
          <span>
            {tr("Draft restored from this device.", "已恢复本机暂存草稿。")}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={resetToSaved}
          >
            {tr("Reset", "重置")}
          </Button>
        </div>
      )}

      <div className="space-y-4">
        {pitFields.map((field) => (
          <FieldInput
            key={field.key}
            field={field}
            value={answers[field.key]}
            onChange={(next) => {
              dirty.current = true;
              setAnswers((prev) => ({ ...prev, [field.key]: next }));
            }}
          />
        ))}
      </div>

      <Separator />

      <div className="space-y-2">
        <Label className="text-sm">{tr("Robot photo", "机器人照片")}</Label>
        {displayPhoto && (
          <img
            src={displayPhoto}
            alt={tr(`Team ${teamNumber} robot`, `${teamNumber} 机器人`)}
            className="max-h-52 w-full rounded-lg border object-cover"
          />
        )}
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full gap-1.5"
          onClick={() => fileInput.current?.click()}
        >
          <Camera className="size-4" />
          {photo
            ? photo.name
            : existing?.photoUrl
              ? tr("Replace photo", "更换照片")
              : tr("Take photo", "拍照上传")}
        </Button>
        {photo && (
          <p className="text-xs text-muted-foreground">
            {tr(
              "Note: photos require an active connection to upload.",
              "提示：照片上传需要网络连接。",
            )}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="pit-notes" className="text-sm">
          {tr("Notes", "备注")}
        </Label>
        <Textarea
          id="pit-notes"
          value={notes}
          onChange={(e) => {
            dirty.current = true;
            setNotes(e.target.value);
          }}
          placeholder={tr(
            "Anything else worth knowing",
            "其他值得记录的信息",
          )}
        />
      </div>

      <Button
        type="button"
        className="h-12 w-full text-base"
        disabled={saving}
        onClick={() => void save()}
      >
        {saving
          ? tr("Saving…", "保存中…")
          : tr("Save pit report", "保存维修区报告")}
      </Button>
    </div>
  );
}

export function PitForm() {
  const { tr } = useI18n();
  const { teamNumber: teamParam } = useParams();
  const teamNumber = Number(teamParam);
  const validTeam = Number.isInteger(teamNumber) && teamNumber > 0;
  const event = useActiveEvent();
  const existing = useQuery(
    api.pit.getReport,
    event && validTeam ? { eventId: event._id, teamNumber } : "skip",
  );

  if (!validTeam) {
    return (
      <p className="text-muted-foreground">
        {tr("Invalid team number.", "无效的队号。")}
      </p>
    );
  }
  if (event === null) {
    return (
      <p className="text-muted-foreground">
        {tr("No active event.", "当前无激活赛事。")}
      </p>
    );
  }
  if (!event || existing === undefined) {
    return <Skeleton className="h-60 w-full" />;
  }

  return (
    <PitFormInner
      key={`${event._id}:${teamNumber}`}
      eventId={event._id}
      teamNumber={teamNumber}
      existing={existing}
    />
  );
}
