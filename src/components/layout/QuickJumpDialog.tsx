import { useQuery } from "convex/react";
import {
  ArrowRight,
  CalendarCog,
  ClipboardList,
  GitCompareArrows,
  Home,
  ListOrdered,
  Search,
  Swords,
  Trophy,
  Users,
  Wrench,
} from "lucide-react";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { useNavigate } from "react-router";
import { api } from "../../../convex/_generated/api";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { formatMatchLabel, TEAM_NUMBER } from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { cn } from "@/lib/utils";

type QuickItem = {
  id: string;
  group: "pages" | "teams" | "matches";
  label: string;
  detail?: string;
  to: string;
  altLabel?: string;
  altTo?: string;
  icon: ComponentType<{ className?: string }>;
  highlight?: boolean;
};

const PAGE_LINKS: {
  to: string;
  en: string;
  zh: string;
  icon: ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}[] = [
  { to: "/", en: "Home", zh: "首页", icon: Home },
  { to: "/matches", en: "Matches", zh: "比赛", icon: ClipboardList },
  { to: "/pit", en: "Pit", zh: "维修区", icon: Wrench },
  { to: "/teams", en: "Teams", zh: "队伍", icon: Users },
  { to: "/compare", en: "Compare", zh: "对比", icon: GitCompareArrows },
  { to: "/predictor", en: "Predictor", zh: "预测", icon: Swords },
  { to: "/picklists", en: "Pick Lists", zh: "选队表", icon: ListOrdered },
  { to: "/alliance", en: "Alliance", zh: "联盟", icon: Trophy },
  {
    to: "/setup",
    en: "Event Setup",
    zh: "赛事设置",
    icon: CalendarCog,
    adminOnly: true,
  },
];

export function QuickJumpDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const { tr } = useI18n();
  const navigate = useNavigate();
  const me = useQuery(api.users.currentUser);
  const event = useActiveEvent();
  // Only subscribe to teams and matches while the palette is open.
  const teams = useQuery(
    api.teams.listWithStats,
    open && event ? { eventId: event._id } : "skip",
  );
  const matches = useQuery(
    api.matches.listMatches,
    open && event ? { eventId: event._id } : "skip",
  );

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setQuery("");
      setActiveIndex(0);
    }
    onOpenChange(next);
  };

  const items = useMemo<QuickItem[]>(() => {
    const q = query.trim().toLowerCase();
    const out: QuickItem[] = [];

    for (const p of PAGE_LINKS) {
      if (p.adminOnly && me?.role !== "admin") continue;
      if (
        !q ||
        p.en.toLowerCase().includes(q) ||
        p.zh.toLowerCase().includes(q) ||
        p.to.toLowerCase().includes(q)
      ) {
        out.push({
          id: `page:${p.to}`,
          group: "pages",
          label: tr(p.en, p.zh),
          to: p.to,
          icon: p.icon,
        });
      }
    }

    if (teams) {
      const matchedTeams = teams.filter(
        (t) =>
          !q ||
          String(t.number).includes(q) ||
          t.nickname.toLowerCase().includes(q),
      );
      for (const t of matchedTeams.slice(0, q ? 8 : 5)) {
        out.push({
          id: `team:${t.number}`,
          group: "teams",
          label: `${t.number} ${t.nickname}`,
          detail:
            t.tbaRank != null
              ? `#${t.tbaRank}${t.epaTotal != null ? `, EPA ${t.epaTotal.toFixed(1)}` : ""}`
              : t.epaTotal != null
                ? `EPA ${t.epaTotal.toFixed(1)}`
                : undefined,
          to: `/teams?team=${t.number}`,
          altLabel: tr("Pit", "维修区"),
          altTo: `/pit/${t.number}`,
          icon: Users,
          highlight: t.number === TEAM_NUMBER,
        });
      }
    }

    if (matches) {
      const matchedMatches = matches.filter((m) => {
        if (!q) return m.hasTeam5515;
        const label = formatMatchLabel(
          m.compLevel,
          m.setNumber,
          m.matchNumber,
        ).toLowerCase();
        return (
          label.includes(q) ||
          m.matchKey.toLowerCase().includes(q) ||
          String(m.matchNumber).includes(q) ||
          m.redTeams.some((n) => String(n).includes(q)) ||
          m.blueTeams.some((n) => String(n).includes(q))
        );
      });
      for (const m of matchedMatches.slice(0, q ? 8 : 5)) {
        const label = formatMatchLabel(
          m.compLevel,
          m.setNumber,
          m.matchNumber,
        );
        out.push({
          id: `match:${m.matchKey}`,
          group: "matches",
          label,
          detail: `${m.redTeams.join(" ")} vs ${m.blueTeams.join(" ")}`,
          to: `/matches/${encodeURIComponent(m.matchKey)}`,
          altLabel: tr("Predict", "预测"),
          altTo: `/predictor?match=${encodeURIComponent(m.matchKey)}`,
          icon: ClipboardList,
          highlight: m.hasTeam5515,
        });
      }
    }

    return out;
  }, [query, me?.role, teams, matches, tr]);

  const safeIndex =
    items.length === 0 ? 0 : Math.min(activeIndex, items.length - 1);

  const go = (to: string) => {
    handleOpenChange(false);
    void navigate(to);
  };

  const groupLabel = (group: QuickItem["group"]) => {
    if (group === "pages") return tr("Pages", "页面");
    if (group === "teams") return tr("Teams", "队伍");
    return tr("Matches", "比赛");
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[18%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-lg"
      >
        <DialogTitle className="sr-only">
          {tr("Quick jump", "快速跳转")}
        </DialogTitle>
        <div className="flex items-center gap-2.5 border-b border-border px-4">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) =>
                  items.length === 0 ? 0 : (i + 1) % items.length,
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) =>
                  items.length === 0
                    ? 0
                    : (i - 1 + items.length) % items.length,
                );
              } else if (e.key === "Enter" && items[safeIndex]) {
                e.preventDefault();
                go(items[safeIndex].to);
              }
            }}
            placeholder={tr(
              "Jump to page, team number, or match...",
              "跳转页面、搜索队号或场次...",
            )}
            className="h-12 flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border border-border px-1.5 py-0.5 text-[13px] text-muted-foreground">
            Esc
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto py-2">
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-muted-foreground">
              {tr("No matching pages, teams, or matches.", "无匹配结果。")}
            </p>
          ) : (
            items.map((item, idx) => {
              const showHeader =
                idx === 0 || items[idx - 1].group !== item.group;
              const isActive = idx === safeIndex;
              return (
                <div key={item.id}>
                  {showHeader && (
                    <p
                      className={cn(
                        "px-4 pb-1 text-[13px] font-medium text-muted-foreground",
                        idx > 0 && "mt-2 border-t border-border pt-2.5",
                      )}
                    >
                      {groupLabel(item.group)}
                    </p>
                  )}
                  <div
                    className={cn(
                      "flex items-center gap-2 px-3 py-1 transition-[background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
                      isActive && "bg-secondary",
                    )}
                    onMouseEnter={() => setActiveIndex(idx)}
                  >
                    <button
                      type="button"
                      onClick={() => go(item.to)}
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left",
                        item.highlight && "border-l-2 border-l-bp-gold pl-2",
                      )}
                    >
                      <item.icon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate text-[15px] font-medium text-foreground tabular-nums">
                        {item.label}
                      </span>
                      {item.detail && (
                        <span className="ml-auto truncate text-[13px] text-muted-foreground tabular-nums">
                          {item.detail}
                        </span>
                      )}
                    </button>
                    {item.altLabel && item.altTo && (
                      <button
                        type="button"
                        onClick={() => go(item.altTo!)}
                        className="shrink-0 rounded-md px-2 py-1 text-[13px] font-medium text-primary transition-[background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-background"
                      >
                        {item.altLabel}
                      </button>
                    )}
                    {isActive && !item.altLabel && (
                      <ArrowRight className="mr-1 size-4 shrink-0 text-muted-foreground" />
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border px-4 py-2 text-[13px] text-muted-foreground">
          <span>
            {tr("Use arrow keys and Enter", "方向键选择，Enter 跳转")}
          </span>
          <span>⌘K / Ctrl+K</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
