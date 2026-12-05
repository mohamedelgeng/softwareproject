import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { safeNext } from "@/lib/navigation";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, { tone: "success" | "info"; text: string }> = {
  "password-changed": { tone: "success", text: "Your password was changed. Sign in with your new password." },
  deactivated: { tone: "info", text: "Your account has been deactivated." },
  registered: { tone: "success", text: "Your account was created. Sign in to continue." },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const notice = typeof params.notice === "string" ? NOTICES[params.notice] : undefined;

  return (
    <div className="mx-auto max-w-md space-y-4">
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {next && !notice && <Alert tone="info">Sign in to continue.</Alert>}
      <Card title="Sign in" description="Welcome back. Enter your email and password.">
        <LoginForm next={next} />
      </Card>
      <p className="text-center text-sm text-muted">
        New here?{" "}
        <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} className="font-medium text-brand hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
