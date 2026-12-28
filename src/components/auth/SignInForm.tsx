import { useAuthActions } from "@convex-dev/auth/react";
import { ConvexError } from "convex/values";
import { Languages } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";

function FieldBlueprint() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{
        maskImage:
          "radial-gradient(ellipse 40% 30% at 50% 26%, transparent 0%, rgb(0 0 0 / 0.5) 60%, black 100%)",
        WebkitMaskImage:
          "radial-gradient(ellipse 40% 30% at 50% 26%, transparent 0%, rgb(0 0 0 / 0.5) 60%, black 100%)",
      }}
    >
      <defs>
        <pattern
          id="bp-grid"
          width="72"
          height="72"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 72 0 L 0 0 0 72"
            fill="none"
            stroke="rgb(219 234 254 / 0.05)"
            strokeWidth="1"
          />
        </pattern>
      </defs>
      <rect width="1440" height="900" fill="url(#bp-grid)" />

      {/* Outer field boundary */}
      <rect
        x="72"
        y="36"
        width="1296"
        height="828"
        rx="16"
        fill="none"
        stroke="rgb(219 234 254 / 0.14)"
        strokeWidth="1.25"
      />
      {/* Alliance zone verticals */}
      <line
        x1="280"
        y1="36"
        x2="280"
        y2="864"
        stroke="rgb(214 51 63 / 0.24)"
        strokeWidth="1.5"
      />
      <line
        x1="1160"
        y1="36"
        x2="1160"
        y2="864"
        stroke="rgb(75 139 255 / 0.28)"
        strokeWidth="1.5"
      />
      {/* Midfield line and center circle */}
      <line
        x1="720"
        y1="36"
        x2="720"
        y2="864"
        stroke="rgb(219 234 254 / 0.12)"
        strokeWidth="1.25"
        strokeDasharray="8 10"
      />
      <circle
        cx="720"
        cy="450"
        r="196"
        fill="none"
        stroke="rgb(219 234 254 / 0.1)"
        strokeWidth="1.25"
      />
      <circle
        cx="720"
        cy="450"
        r="320"
        fill="none"
        stroke="rgb(75 139 255 / 0.12)"
        strokeWidth="1"
      />
      {/* Symmetric wing arcs */}
      <path
        d="M 72 260 A 220 220 0 0 1 72 640"
        fill="none"
        stroke="rgb(214 51 63 / 0.2)"
        strokeWidth="1.25"
      />
      <path
        d="M 1368 260 A 220 220 0 0 0 1368 640"
        fill="none"
        stroke="rgb(75 139 255 / 0.22)"
        strokeWidth="1.25"
      />
      {/* Diagonal truss lines */}
      <line
        x1="280"
        y1="450"
        x2="446"
        y2="292"
        stroke="rgb(219 234 254 / 0.09)"
        strokeWidth="1"
      />
      <line
        x1="280"
        y1="450"
        x2="446"
        y2="608"
        stroke="rgb(219 234 254 / 0.09)"
        strokeWidth="1"
      />
      <line
        x1="1160"
        y1="450"
        x2="994"
        y2="292"
        stroke="rgb(219 234 254 / 0.09)"
        strokeWidth="1"
      />
      <line
        x1="1160"
        y1="450"
        x2="994"
        y2="608"
        stroke="rgb(219 234 254 / 0.09)"
        strokeWidth="1"
      />
      {/* Subtle gold calibration corner ticks */}
      <path
        d="M 72 82 L 72 36 L 118 36 M 1322 36 L 1368 36 L 1368 82 M 72 818 L 72 864 L 118 864 M 1322 864 L 1368 864 L 1368 818"
        fill="none"
        stroke="rgb(245 183 0 / 0.32)"
        strokeWidth="2"
      />
    </svg>
  );
}

export function SignInForm() {
  const { signIn } = useAuthActions();
  const { lang, toggleLang, tr } = useI18n();
  const [flow, setFlow] = useState<"signIn" | "signUp">("signIn");
  const [submitting, setSubmitting] = useState(false);

  return (
    <div
      className="relative flex min-h-dvh flex-col overflow-hidden bg-bp-navy text-white"
      style={{
        backgroundImage:
          "radial-gradient(ellipse 75% 42% at 50% 80%, rgba(19, 91, 236, 0.28) 0%, rgba(11, 35, 82, 0.14) 48%, rgba(8, 20, 39, 0) 76%)",
      }}
    >
      <FieldBlueprint />

      <header className="relative z-10 flex h-15 w-full items-center justify-between px-5 sm:px-8">
        <span className="font-display inline-flex items-center gap-2 text-[1.2rem] font-bold tracking-[-0.03em] text-white">
          <img
            src="/logos/bp-calligraphy.svg"
            alt=""
            className="h-8 w-8 shrink-0 object-contain"
          />
          <span>
            BPScouting{" "}
            <span className="text-bp-gold-on-dark tabular-nums">5515</span>
          </span>
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 gap-1.5 px-2.5 text-[0.8125rem] font-medium text-white/90 hover:bg-white/10 hover:text-white"
          onClick={toggleLang}
          aria-label={tr("Switch language", "切换语言")}
        >
          <Languages className="size-4" />
          {lang === "en" ? "中文" : "EN"}
        </Button>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-5 pt-1 pb-6 sm:px-8 sm:pb-8">
        <div className="mb-4 w-full text-center sm:mb-5">
          <img
            src="/logos/bp-power.svg"
            alt="Blue Power Robotics, HSASJU Shanghai China"
            className="mx-auto mb-3 h-auto w-full max-w-[15.5rem] object-contain sm:mb-3.5 sm:max-w-[21rem]"
          />
          <h1 className="font-display text-[clamp(1.875rem,3.8vw,2.75rem)] leading-[1.02] font-bold tracking-[-0.04em] text-white">
            {tr("Blue Power Scouting", "5515 蓝能侦察")}
          </h1>
          <p className="mx-auto mt-1.5 max-w-[46ch] text-[0.9375rem] leading-[1.45] text-white/80">
            {tr(
              "Live match scouting, pit specs, and alliance strategy for FRC 5515.",
              "FRC 5515 比赛侦察、维修区数据与联盟选拔工作台。",
            )}
          </p>
        </div>

        <section
          aria-label={tr("Account access", "账号登录与注册")}
          className="w-full max-w-[26rem] rounded-xl border border-white/15 bg-card p-5 text-card-foreground shadow-2xl shadow-black/45 sm:p-6"
        >
          <div
            role="group"
            aria-label={tr("Authentication mode", "认证模式")}
            className="bp-segmented mb-4 w-full"
          >
            <button
              type="button"
              aria-pressed={flow === "signIn"}
              data-active={flow === "signIn" ? "true" : undefined}
              className="bp-segmented-item"
              onClick={() => setFlow("signIn")}
            >
              {tr("Sign in", "登录")}
            </button>
            <button
              type="button"
              aria-pressed={flow === "signUp"}
              data-active={flow === "signUp" ? "true" : undefined}
              className="bp-segmented-item"
              onClick={() => setFlow("signUp")}
            >
              {tr("Create account", "注册账号")}
            </button>
          </div>

          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmitting(true);
              const formData = new FormData(e.currentTarget);
              formData.set("flow", flow);
              const email = String(formData.get("email") ?? "")
                .trim()
                .toLowerCase();
              formData.set("email", email);
              if (flow === "signUp") {
                formData.set(
                  "inviteCode",
                  String(formData.get("inviteCode") ?? "").trim(),
                );
              }
              try {
                await signIn("password", formData);
              } catch (err) {
                const detail =
                  err instanceof ConvexError
                    ? String(err.data)
                    : err instanceof Error
                      ? err.message
                      : "";
                const msg =
                  err instanceof Error ? `${detail} ${err.message}` : detail;
                if (flow === "signUp" && /invite/i.test(msg)) {
                  toast.error(
                    tr(
                      "Invalid team invite code. Ask your 5515 scouting lead.",
                      "队内邀请码无效，请向 5515 侦察负责人确认。",
                    ),
                  );
                } else if (flow === "signUp") {
                  toast.error(
                    tr(
                      "Sign-up failed: check the invite code and use a password of at least 8 characters.",
                      "注册失败：请检查队内邀请码，密码至少需要 8 位字符。",
                    ),
                  );
                } else {
                  toast.error(
                    tr(
                      "Sign-in failed: check your email and password, or create an account.",
                      "登录失败：请检查邮箱和密码，或先注册账号。",
                    ),
                  );
                }
              } finally {
                setSubmitting(false);
              }
            }}
          >
            {flow === "signUp" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-[0.8125rem]">
                    {tr("Display name", "显示名称")}
                  </Label>
                  <Input
                    id="name"
                    name="name"
                    className="h-9 text-[0.9375rem]"
                    placeholder={tr("Scout name", "侦察员姓名")}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inviteCode" className="text-[0.8125rem]">
                    {tr("Team invite code", "队内邀请码")}
                  </Label>
                  <Input
                    id="inviteCode"
                    name="inviteCode"
                    autoComplete="off"
                    className="h-9 text-[0.9375rem]"
                    placeholder={tr(
                      "Ask your scouting lead",
                      "请向负责人获取邀请码",
                    )}
                    required
                  />
                </div>
              </>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-[0.8125rem]">
                {tr("Email", "邮箱")}
              </Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                className="h-9 text-[0.9375rem]"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-[0.8125rem]">
                {tr("Password", "密码")}
              </Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={
                  flow === "signIn" ? "current-password" : "new-password"
                }
                className="h-9 text-[0.9375rem]"
                required
              />
            </div>
            <Button
              type="submit"
              className="mt-1 h-10 w-full bg-primary text-[0.9375rem] font-medium text-primary-foreground hover:bg-bp-blue-hover"
              disabled={submitting}
            >
              {flow === "signIn"
                ? tr("Sign in", "登录")
                : tr("Create account", "创建账号")}
            </Button>
          </form>
        </section>
      </main>
    </div>
  );
}
