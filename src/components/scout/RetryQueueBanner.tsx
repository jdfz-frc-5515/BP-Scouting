import { useConvex, useMutation } from "convex/react";
import {
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Trash2,
  WifiOff,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import {
  getRetryQueue,
  removeRetryItem,
  subscribeRetryQueue,
  updateRetryItem,
  type RetryItem,
} from "@/lib/draftQueue";
import { useI18n } from "@/lib/i18n";

const FLUSH_INTERVAL_MS = 15_000;

export function RetryQueueBanner() {
  const { tr } = useI18n();
  const convex = useConvex();
  const submitMatch = useMutation(api.matches.submitReport);
  const submitPit = useMutation(api.pit.submitReport);
  const saveSuperNote = useMutation(api.superNotes.saveNote);

  const [queue, setQueue] = useState<RetryItem[]>(() => getRetryQueue());
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [flushing, setFlushing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const flushingRef = useRef(false);

  useEffect(() => {
    return subscribeRetryQueue(() => setQueue(getRetryQueue()));
  }, []);

  const flush = useCallback(async () => {
    if (
      flushingRef.current ||
      (typeof navigator !== "undefined" && !navigator.onLine) ||
      !convex.connectionState().isWebSocketConnected
    ) {
      return;
    }
    const pending = getRetryQueue();
    if (pending.length === 0) return;

    flushingRef.current = true;
    setFlushing(true);
    try {
      for (const item of pending) {
        try {
          if (item.kind === "match") {
            await submitMatch(item.payload as never);
          } else if (item.kind === "pit") {
            await submitPit(item.payload as never);
          } else {
            await saveSuperNote(item.payload as never);
          }
          removeRetryItem(item.id);
        } catch (err) {
          const message =
            err instanceof Error ? err.message : tr("Sync failed", "同步失败");
          updateRetryItem(item.id, {
            attempts: item.attempts + 1,
            lastError: message,
          });
        }
      }
    } finally {
      flushingRef.current = false;
      setFlushing(false);
    }
  }, [convex, submitMatch, submitPit, saveSuperNote, tr]);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      void flush();
    };
    const onOffline = () => setOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const timer = window.setInterval(() => {
      if (navigator.onLine && getRetryQueue().length > 0) {
        void flush();
      }
    }, FLUSH_INTERVAL_MS);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.clearInterval(timer);
    };
  }, [flush]);

  if (online && queue.length === 0) return null;

  return (
    <div
      role="status"
      className="border-b border-bp-gold/40 bg-bp-gold/10 text-foreground"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 text-[0.8125rem] sm:px-6">
        <WifiOff className="size-4 shrink-0 text-amber-700 dark:text-bp-gold-on-dark" />
        <span className="font-medium">
          {!online
            ? tr(
                "Offline: changes stay queued on this device.",
                "已离线：数据暂存于本机，联网后自动提交。",
              )
            : tr(
                `${queue.length} queued submission${queue.length === 1 ? "" : "s"} waiting to sync.`,
                `有 ${queue.length} 条记录待重新同步。`,
              )}
        </span>
        {!online && queue.length > 0 && (
          <span className="text-muted-foreground tabular-nums">
            {tr(`(${queue.length} queued)`, `（待同步 ${queue.length} 条）`)}
          </span>
        )}

        {queue.length > 0 && (
          <div className="ml-auto flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 px-3 text-[0.8125rem]"
              disabled={!online || flushing}
              onClick={() => void flush()}
            >
              <RefreshCw
                className={flushing ? "size-3.5 animate-spin" : "size-3.5"}
              />
              {flushing
                ? tr("Retrying...", "重试中...")
                : tr("Retry now", "立即重试")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1 px-2.5 text-[0.8125rem]"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
            >
              {expanded ? (
                <>
                  {tr("Hide", "收起")}
                  <ChevronUp className="size-3.5" />
                </>
              ) : (
                <>
                  {tr("Details", "详情")}
                  <ChevronDown className="size-3.5" />
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      {expanded && queue.length > 0 && (
        <div className="border-t border-bp-gold/25">
          <div className="mx-auto max-w-7xl divide-y divide-bp-gold/20 px-4 sm:px-6">
            {queue.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 py-2.5 text-[0.8125rem]"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {item.label}
                  </p>
                  <p className="text-muted-foreground tabular-nums">
                    {tr(
                      `Attempts: ${item.attempts}`,
                      `已重试：${item.attempts} 次`,
                    )}
                    {item.lastError ? `: ${item.lastError}` : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  title={tr("Discard item", "丢弃该条记录")}
                  aria-label={tr(`Discard ${item.label}`, `丢弃 ${item.label}`)}
                  onClick={() => removeRetryItem(item.id)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
