import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/layout/auth-shell";
import { Alert } from "@/components/ui/alert";
import { safeNext } from "@/lib/navigation";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, { tone: "success" | "info"; text: string }> = {
  "password-changed": { tone: "success", text: "Your password was changed. Sign in with your new password." },
  deactivated: { tone: "info", text: "Your account has been deactivated." },
  registered: { tone: "success", text: "Your account was created. Sign in to continue." },
  "password-reset": { tone: "success", text: "Your new password is saved and every other session was signed out. Sign in with it now." },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const notice = typeof params.notice === "string" ? NOTICES[params.notice] : undefined;

  return (
    <AuthShell eyebrow="Welcome back" title="Sign in" quote="The journey is the reward, and planning it should be a pleasure too.">
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {next && !notice && <Alert tone="info">Sign in to continue.</Alert>}
      <LoginForm next={next} />
      <p className="-mt-2 text-right text-sm">
        <Link href="/forgot-password" className="text-muted underline-offset-4 hover:text-ink hover:underline">
          Forgot your password?
        </Link>
      </p>
      <p className="text-sm text-muted">
        New here?{" "}
        <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} className="font-medium text-accent-ink underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
