import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/layout/auth-shell";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Forgot password" };

/** ACC-07: ask for a password reset link by email. */
export default function ForgotPasswordPage() {
  return (
    <AuthShell eyebrow="Account recovery" title="Forgot your password?" quote="Every great trip starts with getting back on the road.">
      <p className="text-sm text-muted">Enter the email address of your account and we will send you a link to choose a new password. The link expires in 30 minutes.</p>
      <ForgotPasswordForm />
      <p className="text-sm text-muted">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-accent-ink underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
