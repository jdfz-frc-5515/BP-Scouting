import { useMutation, useQuery } from "convex/react";
import { ArrowRight, Crown, Merge, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
      <p className="text-[15px] text-muted-foreground">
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
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.1] font-bold tracking-[-0.03em] text-foreground">
          {tr("Pick lists", "选队清单")}
        </h1>
        <p className="mt-1.5 text-[13px] text-muted-foreground">
          {tr(
            "Build personal tier drafts and maintain the shared primary board.",
            "维护个人梯度草稿与团队主选队榜。",
          )}
        </p>
      </header>

      <section className="overflow-hidden rounded-xl border border-white/10 bg-bp-navy text-white">
        <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-5 sm:px-6">
          <div className="space-y-1.5">
            <h2 className="bp-section-title flex items-center gap-2 text-white">
              <Crown className="size-5 shrink-0 text-bp-gold-on-dark" />
              {tr("Primary pick list", "主选队榜")}
            </h2>
            <p className="text-[13px] text-white/75">
              {tr(
                "Admin-owned. Build it by hand or merge personal drafts.",
                "由管理员维护，可手动排序或合并所有成员的个人榜单。",
              )}
            </p>
          </div>
          {primary && (
            <span className="text-[13px] font-medium text-white/85 tabular-nums">
              {listSummary(primary)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-white/10 px-5 py-3.5 sm:px-6">
          {primary ? (
            <Button
              nativeButton={false}
              className="h-9 gap-1.5 px-4 text-[13px] font-semibold"
              render={<Link to={`/picklists/${primary._id}`} />}
            >
              {tr("Open primary", "打开主榜单")}
              <ArrowRight className="size-4" />
            </Button>
          ) : me?.role === "admin" ? (
            <Button
              className="h-9 px-4 text-[13px] font-semibold"
              onClick={async () => {
                const id = await ensurePrimary({ eventId: event._id });
                void navigate(`/picklists/${id}`);
              }}
            >
              {tr("Create primary list", "创建主榜单")}
            </Button>
          ) : (
            <span className="text-[13px] text-white/70">
              {tr("Not created yet.", "尚未创建。")}
            </span>
          )}
          {me?.role === "admin" && (
            <Button
              type="button"
              variant="ghost"
              className="h-9 gap-1.5 px-3 text-[13px] text-white/90 hover:bg-white/10 hover:text-white"
              onClick={() => setConfirmMergeOpen(true)}
            >
              <Merge className="size-4" />
              {tr("Merge personal lists", "合并个人榜单")}
            </Button>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <div className="border-b border-border pb-3">
          <h2 className="bp-section-title text-foreground">
            {tr("My pick lists", "我的榜单")}
          </h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {tr(
              "Yours alone: admins merge these into the primary list by consensus score.",
              "仅你可编辑，管理员可按共识评分合并至主选队榜。",
            )}
          </p>
        </div>

        {myLists.length > 0 && (
          <div className="divide-y divide-border border-b border-border">
            {myLists.map((l) => (
              <div
                key={l._id}
                className="flex items-center justify-between gap-3 py-3.5"
              >
                <Link
                  to={`/picklists/${l._id}`}
                  className="group min-w-0 flex-1"
                >
                  <p className="truncate text-[15px] font-semibold text-foreground transition-[color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-primary">
                    {l.name}
                  </p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground tabular-nums">
                    {listSummary(l)}
                  </p>
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-9 text-muted-foreground hover:text-destructive"
                  aria-label={tr(`Delete ${l.name}`, `删除 ${l.name}`)}
                  onClick={() => setDeleteTarget({ _id: l._id, name: l.name })}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        )}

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
            className="h-10 text-[15px] md:text-[15px]"
            placeholder={tr("New list name", "新榜单名称")}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Button
            type="submit"
            variant="outline"
            className="h-10 gap-1.5 px-3.5 text-[13px] font-medium"
            aria-label={tr("Create list", "创建榜单")}
          >
            <Plus className="size-4" />
            {tr("Create", "创建")}
          </Button>
        </form>
      </section>

      {me?.role === "admin" && allLists && allLists.length > 0 && (
        <section>
          <div className="border-b border-border pb-3">
            <h2 className="bp-section-title text-foreground">
              {tr("Everyone's lists", "所有成员榜单")}
            </h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {tr(
                "Included when merging into primary.",
                "合并主榜单时会使用以下榜单。",
              )}
            </p>
          </div>
          <div className="divide-y divide-border border-b border-border">
            {allLists.map((l) => (
              <Link
                key={l._id}
                to={`/picklists/${l._id}`}
                className="group flex items-center justify-between gap-4 border-l-2 border-l-transparent py-3.5 pr-2 pl-0 transition-[background-color,border-color,padding] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-l-primary hover:bg-secondary/50 hover:pl-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold text-foreground">
                    {l.name}
                  </p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground tabular-nums">
                    {listSummary(l)}
                  </p>
                </div>
                <span className="shrink-0 text-[13px] font-medium text-muted-foreground">
                  {l.ownerName}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <AlertDialog open={confirmMergeOpen} onOpenChange={setConfirmMergeOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">
              {tr("Overwrite primary pick list?", "覆盖主选队榜？")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[15px]">
              {tr(
                `This will replace the current primary list tiers using a consensus merge of ${allLists?.length ?? 0} personal list(s). Manual edits on Primary will be overwritten.`,
                `此操作将使用 ${allLists?.length ?? 0} 份个人榜单的共识评分覆盖当前主选队榜，主榜单上的手动排序将被替换。`,
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className="h-9 text-[13px]"
              disabled={busy}
            >
              {tr("Cancel", "取消")}
            </AlertDialogCancel>
            <AlertDialogAction
              type="button"
              variant="destructive"
              className="h-9 text-[13px]"
              disabled={busy}
              onClick={() => void confirmMerge()}
            >
              {busy
                ? tr("Merging...", "合并中...")
                : tr("Merge and overwrite", "确认合并覆盖")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">
              {tr("Delete pick list?", "删除选队榜？")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[15px]">
              {deleteTarget
                ? tr(
                    `Permanently delete "${deleteTarget.name}"? This cannot be undone.`,
                    `确定永久删除“${deleteTarget.name}”吗？此操作无法撤销。`,
                  )
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className="h-9 text-[13px]"
              disabled={busy}
            >
              {tr("Cancel", "取消")}
            </AlertDialogCancel>
            <AlertDialogAction
              type="button"
              variant="destructive"
              className="h-9 text-[13px]"
              disabled={busy}
              onClick={() => void confirmDelete()}
            >
              {busy ? tr("Deleting...", "删除中...") : tr("Delete", "删除")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
