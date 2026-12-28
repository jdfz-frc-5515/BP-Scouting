import { useMutation, useQuery } from "convex/react";
import { Crown, Merge, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";

export function PickLists() {
  const { tr } = useI18n();
  const navigate = useNavigate();
  const event = useActiveEvent();
  const me = useQuery(api.users.currentUser);
  const myLists = useQuery(
    api.picklists.myLists,
    event ? { eventId: event._id } : "skip",
  );
  const primary = useQuery(
    api.picklists.primaryList,
    event ? { eventId: event._id } : "skip",
  );
  const allLists = useQuery(
    api.picklists.allPersonalLists,
    event && me?.role === "admin" ? { eventId: event._id } : "skip",
  );
  const createList = useMutation(api.picklists.createList);
  const deleteList = useMutation(api.picklists.deleteList);
  const ensurePrimary = useMutation(api.picklists.ensurePrimary);
  const merge = useMutation(api.picklists.mergeIntoPrimary);

  const [newName, setNewName] = useState("");
  const [confirmMergeOpen, setConfirmMergeOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    _id: Id<"pickLists">;
    name: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  if (event === null) {
    return (
      <p className="text-muted-foreground">
        {tr("No active event.", "当前无激活赛事。")}
      </p>
    );
  }
  if (!event || myLists === undefined) {
    return <Skeleton className="h-60 w-full" />;
  }

  const listSummary = (l: {
    t1: number[];
    t2: number[];
    t3: number[];
    dnp: number[];
  }) =>
    `T1 ${l.t1.length} · T2 ${l.t2.length} · T3 ${l.t3.length} · DNP ${l.dnp.length}`;

  const confirmMerge = async () => {
    setBusy(true);
    try {
      await merge({ eventId: event._id });
      setConfirmMergeOpen(false);
      toast.success(
        tr(
          "Merged all personal lists into primary",
          "已将所有个人榜单合并为主榜单",
        ),
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Merge failed", "合并失败"),
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteList({ listId: deleteTarget._id });
      toast.success(
        tr(`Deleted "${deleteTarget.name}"`, `已删除“${deleteTarget.name}”`),
      );
      setDeleteTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Delete failed", "删除失败"),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Crown className="size-5 text-bp-gold" />
            {tr("Primary pick list", "主选队榜")}
          </CardTitle>
          <CardDescription>
            {tr(
              "Admin-owned. Build it by hand or merge everyone's lists.",
              "由管理员维护，可手动排序或合并所有成员的个人榜单。",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          {primary ? (
            <>
              <Button
                nativeButton={false}
                variant="outline"
                render={<Link to={`/picklists/${primary._id}`} />}
              >
                {tr("Open primary", "打开主榜单")}
              </Button>
              <span className="text-sm text-muted-foreground tabular-nums">
                {listSummary(primary)}
              </span>
            </>
          ) : me?.role === "admin" ? (
            <Button
              variant="outline"
              onClick={async () => {
                const id = await ensurePrimary({ eventId: event._id });
                void navigate(`/picklists/${id}`);
              }}
            >
              {tr("Create primary list", "创建主榜单")}
            </Button>
          ) : (
            <span className="text-sm text-muted-foreground">
              {tr("Not created yet.", "尚未创建。")}
            </span>
          )}
          {me?.role === "admin" && (
            <Button
              variant="outline"
              className="gap-1.5"
              onClick={() => setConfirmMergeOpen(true)}
            >
              <Merge className="size-4" />
              {tr("Merge personal lists", "合并个人榜单")}
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tr("My pick lists", "我的榜单")}</CardTitle>
          <CardDescription>
            {tr(
              "Yours alone — admins merge these into the primary list by consensus score.",
              "仅你可编辑 — 管理员可按共识评分合并至主选队榜。",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {myLists.map((l) => (
            <div
              key={l._id}
              className="flex items-center justify-between gap-2 rounded-lg border p-3"
            >
              <Link to={`/picklists/${l._id}`} className="min-w-0 flex-1">
                <p className="truncate font-medium">{l.name}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {listSummary(l)}
                </p>
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={tr(`Delete ${l.name}`, `删除 ${l.name}`)}
                onClick={() => setDeleteTarget({ _id: l._id, name: l.name })}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const id = await createList({
                eventId: event._id,
                name: newName,
              });
              setNewName("");
              void navigate(`/picklists/${id}`);
            }}
          >
            <Input
              placeholder={tr("New list name", "新榜单名称")}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <Button type="submit" variant="outline" aria-label={tr("Create list", "创建榜单")}>
              <Plus className="size-4" />
            </Button>
          </form>
        </CardContent>
      </Card>

      {me?.role === "admin" && allLists && allLists.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{tr("Everyone's lists", "所有成员榜单")}</CardTitle>
            <CardDescription>
              {tr("Included when merging into primary.", "合并主榜单时会使用以下榜单。")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {allLists.map((l) => (
              <Link
                key={l._id}
                to={`/picklists/${l._id}`}
                className="flex items-center justify-between gap-2 rounded-lg border p-3 hover:bg-muted/40"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{l.name}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {listSummary(l)}
                  </p>
                </div>
                <Badge variant="secondary">{l.ownerName}</Badge>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={confirmMergeOpen} onOpenChange={setConfirmMergeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {tr("Overwrite primary pick list?", "覆盖主选队榜？")}
            </DialogTitle>
            <DialogDescription>
              {tr(
                `This will replace the current primary list tiers using a consensus merge of ${allLists?.length ?? 0} personal list(s). Manual edits on Primary will be overwritten.`,
                `此操作将使用 ${allLists?.length ?? 0} 份个人榜单的共识评分覆盖当前主选队榜，主榜单上的手动排序将被替换。`,
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setConfirmMergeOpen(false)}
            >
              {tr("Cancel", "取消")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => void confirmMerge()}
            >
              {busy
                ? tr("Merging…", "合并中…")
                : tr("Merge & overwrite", "确认合并覆盖")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {tr("Delete pick list?", "删除选队榜？")}
            </DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? tr(
                    `Permanently delete "${deleteTarget.name}"? This cannot be undone.`,
                    `确定永久删除“${deleteTarget.name}”吗？此操作无法撤销。`,
                  )
                : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setDeleteTarget(null)}
            >
              {tr("Cancel", "取消")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => void confirmDelete()}
            >
              {busy ? tr("Deleting…", "删除中…") : tr("Delete", "删除")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
