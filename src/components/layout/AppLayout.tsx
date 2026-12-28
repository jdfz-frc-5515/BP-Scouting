import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import {
  CalendarCog,
  ClipboardList,
  GitCompareArrows,
  Home,
  Languages,
  ListOrdered,
  LogOut,
  Menu,
  Moon,
  Sun,
  Swords,
  Trophy,
  Users,
  Wrench,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useState, type ComponentType } from "react";
import { NavLink, Outlet } from "react-router";
import { api } from "../../../convex/_generated/api";
import { RetryQueueBanner } from "@/components/scout/RetryQueueBanner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type NavItem = {
  to: string;
  en: string;
  zh: string;
  icon: ComponentType<{ className?: string }>;
  end?: boolean;
  adminOnly?: boolean;
};

const NAV: NavItem[] = [
  { to: "/", en: "Home", zh: "首页", icon: Home, end: true },
  { to: "/matches", en: "Matches", zh: "比赛", icon: ClipboardList },
  { to: "/pit", en: "Pit", zh: "维修区", icon: Wrench },
  { to: "/teams", en: "Teams", zh: "队伍", icon: Users },
  { to: "/compare", en: "Compare", zh: "对比", icon: GitCompareArrows },
  { to: "/predictor", en: "Predictor", zh: "预测", icon: Swords },
  { to: "/picklists", en: "Pick Lists", zh: "选队表", icon: ListOrdered },
  { to: "/alliance", en: "Alliance", zh: "联盟", icon: Trophy },
  {
    to: "/setup",
    en: "Setup",
    zh: "设置",
    icon: CalendarCog,
    adminOnly: true,
  },
];

function NavItems({
  onNavigate,
  onNavy,
}: {
  onNavigate?: () => void;
  onNavy?: boolean;
}) {
  const me = useQuery(api.users.currentUser);
  const { tr } = useI18n();
  return (
    <>
      {NAV.filter((n) => !n.adminOnly || me?.role === "admin").map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors",
              isActive
                ? "bg-bp-blue text-white"
                : onNavy
                  ? "text-white/75 hover:bg-white/10 hover:text-white"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )
          }
        >
          <n.icon className="size-4 shrink-0" />
          {tr(n.en, n.zh)}
        </NavLink>
      ))}
    </>
  );
}

export function AppLayout() {
  const { signOut } = useAuthActions();
  const { resolvedTheme, setTheme } = useTheme();
  const { lang, toggleLang, tr } = useI18n();
  const me = useQuery(api.users.currentUser);
  const activeEvent = useQuery(api.events.activeEvent);
  const [navOpen, setNavOpen] = useState(false);

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-bp-navy text-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4">
          <Sheet open={navOpen} onOpenChange={setNavOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={tr("Open navigation", "打开导航菜单")}
                  className="text-white hover:bg-white/10 hover:text-white lg:hidden"
                >
                  <Menu />
                </Button>
              }
            />
            <SheetContent side="left" className="w-64 p-4">
              <SheetHeader className="p-0 pb-4">
                <SheetTitle className="flex items-center gap-2">
                  <span>BPScouting</span>
                  <Badge className="bg-bp-gold text-bp-navy font-bold hover:bg-bp-gold">
                    5515
                  </Badge>
                </SheetTitle>
              </SheetHeader>
              {activeEvent && (
                <p className="mb-3 truncate rounded-md bg-muted px-2.5 py-1.5 text-xs text-muted-foreground">
                  {activeEvent.name}
                </p>
              )}
              <nav className="flex flex-col gap-1">
                <NavItems onNavigate={() => setNavOpen(false)} />
              </nav>
            </SheetContent>
          </Sheet>

          <NavLink to="/" className="flex shrink-0 items-center gap-1.5">
            <span className="text-base font-bold tracking-tight">
              BPScouting
            </span>
            <Badge className="bg-bp-gold px-1.5 text-[11px] font-bold text-bp-navy hover:bg-bp-gold">
              5515
            </Badge>
          </NavLink>

          {activeEvent && (
            <Badge className="hidden max-w-44 truncate bg-white/15 text-white xl:inline-flex">
              {activeEvent.key}
            </Badge>
          )}

          <nav className="ml-3 hidden items-center gap-0.5 lg:flex">
            <NavItems onNavy />
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <span className="hidden max-w-32 truncate text-xs text-white/75 2xl:inline">
              {me?.name ?? me?.email}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1 px-2 text-xs text-white hover:bg-white/10 hover:text-white"
              onClick={toggleLang}
              aria-label={tr("Switch language", "切换语言")}
            >
              <Languages className="size-3.5" />
              {lang === "en" ? "中文" : "EN"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-white hover:bg-white/10 hover:text-white"
              aria-label={tr("Toggle theme", "切换深浅色主题")}
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
            >
              {resolvedTheme === "dark" ? <Sun /> : <Moon />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-white hover:bg-white/10 hover:text-white"
              aria-label={tr("Sign out", "退出登录")}
              onClick={() => void signOut()}
            >
              <LogOut />
            </Button>
          </div>
        </div>
      </header>
      <RetryQueueBanner />
      <main className="mx-auto max-w-7xl p-4 pb-24">
        <Outlet />
      </main>
    </div>
  );
}
