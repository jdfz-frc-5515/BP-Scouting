import { useAuthActions } from "@convex-dev/auth/react";
import { ConvexError } from "convex/values";
import { Languages } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";

export function SignInForm() {
  const { signIn } = useAuthActions();
  const { lang, toggleLang, tr } = useI18n();
  const [flow, setFlow] = useState<"signIn" | "signUp">("signIn");
  const [submitting, setSubmitting] = useState(false);

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-gradient-to-b from-bp-navy via-bp-navy-soft to-background p-4">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="absolute top-4 right-4 gap-1.5 text-white/90 hover:bg-white/10 hover:text-white"
        onClick={toggleLang}
      >
        <Languages className="size-4" />
        {lang === "en" ? "中文" : "EN"}
      </Button>

      <Card className="w-full max-w-sm border-white/15 shadow-xl">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-2">
            <CardTitle className="text-2xl font-bold tracking-tight">
              BPScouting
            </CardTitle>
            <Badge className="bg-bp-gold text-bp-navy font-bold hover:bg-bp-gold">
              5515
            </Badge>
          </div>
          <CardDescription>
            {tr(
              `FRC 5515 Blue Power Robotics · ${flow === "signIn" ? "Sign in" : "Create account"}`,
              `FRC 5515 Blue Power Robotics · ${flow === "signIn" ? "登录" : "注册账号"}`,
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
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
                      "Sign-up failed — check the invite code and use a password of at least 8 characters.",
                      "注册失败 — 请检查队内邀请码，密码至少需要 8 位字符。",
                    ),
                  );
                } else {
                  toast.error(
                    tr(
                      "Sign-in failed — check your email and password, or create an account.",
                      "登录失败 — 请检查邮箱和密码，或先注册账号。",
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
                  <Label htmlFor="name">{tr("Display name", "显示名称")}</Label>
                  <Input
                    id="name"
                    name="name"
                    placeholder={tr("Scout name", "侦察员姓名")}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inviteCode">
                    {tr("Team invite code", "队内邀请码")}
                  </Label>
                  <Input
                    id="inviteCode"
                    name="inviteCode"
                    autoComplete="off"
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
              <Label htmlFor="email">{tr("Email", "邮箱")}</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">{tr("Password", "密码")}</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={
                  flow === "signIn" ? "current-password" : "new-password"
                }
                required
              />
            </div>
            <Button type="submit" className="h-11 w-full" disabled={submitting}>
              {flow === "signIn"
                ? tr("Sign in", "登录")
                : tr("Create account", "创建账号")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => setFlow(flow === "signIn" ? "signUp" : "signIn")}
            >
              {flow === "signIn"
                ? tr("New scout? Create an account", "新队员？注册账号")
                : tr("Have an account? Sign in", "已有账号？直接登录")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
