import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import {
  CalendarCog,
  Check,
  ClipboardList,
  GitCompareArrows,
  Home,
  Languages,
  ListOrdered,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Search,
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
import { QuickJumpDialog } from "@/components/layout/QuickJumpDialog";
import { RetryQueueBanner } from "@/components/scout/RetryQueueBanner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
  { to: "/picklists", en: "Pick lists", zh: "选队表", icon: ListOrdered },
  { to: "/alliance", en: "Alliance", zh: "联盟", icon: Trophy },
  {
    to: "/setup",
    en: "Setup",
    zh: "设置",
    icon: CalendarCog,
    adminOnly: true,
  },
];

function DesktopNavItems() {
  const me = useQuery(api.users.currentUser);
  const { tr } = useI18n();
  return (
    <>
      {NAV.filter((n) => !n.adminOnly || me?.role === "admin").map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          className={({ isActive }) =>
            cn(
              "relative inline-flex h-15 shrink-0 items-center px-2.5 text-[0.8125rem] font-medium whitespace-nowrap transition-[color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
              "after:pointer-events-none after:absolute after:inset-x-2.5 after:bottom-0 after:h-[2px] after:transition-[opacity,transform] after:duration-150 after:ease-[cubic-bezier(0.22,1,0.36,1)]",
              isActive
                ? "text-white after:scale-x-100 after:bg-bp-gold-on-dark after:opacity-100"
                : "text-white/75 after:scale-x-50 after:bg-white/40 after:opacity-0 hover:text-white",
            )
          }
        >
          {tr(n.en, n.zh)}
        </NavLink>
      ))}
    </>
  );
}

function MobileNavItems({ onNavigate }: { onNavigate: () => void }) {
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
              "flex min-h-10 items-center gap-2.5 border-l-2 px-3 py-2 text-[0.9375rem] font-medium whitespace-nowrap transition-[color,background-color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
              isActive
                ? "border-primary bg-secondary text-foreground"
                : "border-transparent text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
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
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { lang, toggleLang, tr } = useI18n();
  const me = useQuery(api.users.currentUser);
  const activeEvent = useQuery(api.events.activeEvent);
  const [navOpen, setNavOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-40 h-15 border-b border-white/10 bg-bp-navy/95 text-white backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center gap-2 px-4 sm:px-6">
          <Sheet open={navOpen} onOpenChange={setNavOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={tr("Open navigation", "打开导航菜单")}
                  className="-ml-1.5 text-white hover:bg-white/10 hover:text-white lg:hidden"
                >
                  <Menu className="size-5" />
                </Button>
              }
            />
            <SheetContent side="left" className="w-72 p-0">
              <SheetHeader className="border-b border-border px-5 py-4">
                <SheetTitle className="font-display flex items-center gap-2.5 text-[1.2rem] font-bold tracking-[-0.03em] text-foreground">
                  <img
                    src="/logos/bp-calligraphy-dark.svg"
                    alt=""
                    className="h-8 w-8 shrink-0 object-contain dark:hidden"
                  />
                  <img
                    src="/logos/bp-calligraphy.svg"
                    alt=""
                    className="hidden h-8 w-8 shrink-0 object-contain dark:block"
                  />
                  <span>
                    BPScouting{" "}
                    <span className="text-amber-800 tabular-nums dark:text-bp-gold-on-dark">
                      5515
                    </span>
                  </span>
                </SheetTitle>
                {activeEvent && (
                  <p className="truncate pt-1 text-[0.8125rem] text-muted-foreground">
                    {activeEvent.name}
                  </p>
                )}
              </SheetHeader>
              <nav className="flex flex-col py-2">
                <MobileNavItems onNavigate={() => setNavOpen(false)} />
              </nav>
            </SheetContent>
          </Sheet>

          <NavLink
            to="/"
            className="font-display inline-flex shrink-0 items-center gap-2 text-[1.2rem] font-bold tracking-[-0.03em] text-white transition-[opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-90"
          >
            <img
              src="/logos/bp-calligraphy.svg"
              alt=""
              className="h-8 w-8 shrink-0 object-contain"
            />
            <span>
              BPScouting{" "}
              <span className="text-bp-gold-on-dark tabular-nums">5515</span>
            </span>
          </NavLink>

          {activeEvent && (
            <span className="ml-2 hidden max-w-36 truncate border-l border-white/15 pl-3 text-[0.8125rem] text-white/65 xl:inline">
              {activeEvent.key}
            </span>
          )}

          <nav
            aria-label={tr("Primary navigation", "主导航")}
            className="ml-4 hidden h-full items-center lg:flex"
          >
            <DesktopNavItems />
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            {me && (
              <span className="mr-2 hidden max-w-32 truncate text-[0.8125rem] text-white/70 2xl:inline">
                {me.name ?? me.email}
              </span>
            )}
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-white/90 hover:bg-white/10 hover:text-white"
                    onClick={() => setQuickOpen(true)}
                    aria-label={tr("Quick jump (Cmd+K)", "快速跳转 (Cmd+K)")}
                  />
                }
              >
                <Search className="size-4" />
              </TooltipTrigger>
              <TooltipContent className="text-[13px]">
                {tr("Quick jump (⌘K)", "快速跳转 (⌘K)")}
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 gap-1.5 px-2.5 text-[0.8125rem] font-medium text-white/90 hover:bg-white/10 hover:text-white"
                    onClick={toggleLang}
                    aria-label={tr("Switch language", "切换语言")}
                  />
                }
              >
                <Languages className="size-4" />
                {lang === "en" ? "中文" : "EN"}
              </TooltipTrigger>
              <TooltipContent className="text-[13px]">
                {tr("Switch language", "切换语言")}
              </TooltipContent>
            </Tooltip>
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <DropdownMenuTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 text-white/90 hover:bg-white/10 hover:text-white"
                          aria-label={tr("Theme", "主题")}
                        />
                      }
                    />
                  }
                >
                  {resolvedTheme === "dark" ? (
                    <Moon className="size-4" />
                  ) : (
                    <Sun className="size-4" />
                  )}
                </TooltipTrigger>
                <TooltipContent className="text-[13px]">
                  {tr("Theme", "主题")}
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" className="w-40">
                {(
                  [
                    { value: "light", label: tr("Light", "浅色"), Icon: Sun },
                    { value: "dark", label: tr("Dark", "深色"), Icon: Moon },
                    {
                      value: "system",
                      label: tr("System", "跟随系统"),
                      Icon: Monitor,
                    },
                  ] as const
                ).map(({ value, label, Icon }) => (
                  <DropdownMenuItem
                    key={value}
                    className="justify-between text-[13px]"
                    onClick={() => setTheme(value)}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Icon className="size-4" />
                      {label}
                    </span>
                    {theme === value && <Check className="size-4 text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-white/90 hover:bg-white/10 hover:text-white"
                    aria-label={tr("Sign out", "退出登录")}
                    onClick={() => void signOut()}
                  />
                }
              >
                <LogOut className="size-4" />
              </TooltipTrigger>
              <TooltipContent className="text-[13px]">
                {tr("Sign out", "退出登录")}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      </header>
      <QuickJumpDialog open={quickOpen} onOpenChange={setQuickOpen} />
      <RetryQueueBanner />
      <main className="mx-auto max-w-7xl px-4 py-6 pb-24 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
