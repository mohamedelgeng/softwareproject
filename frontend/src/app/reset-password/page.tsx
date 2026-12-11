import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/layout/auth-shell";
import { Alert } from "@/components/ui/alert";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Choose a new password" };

/** ACC-07: the page an emailed reset link opens. */
export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token } = await searchParams;
  const value = typeof token === "string" ? token : "";
  return (
    <AuthShell eyebrow="Account recovery" title="Choose a new password" quote="A fresh start is the best kind of departure.">
      {value ? (
        <ResetPasswordForm token={value} />
      ) : (
        <Alert tone="error">
          This link is incomplete.{" "}
          <Link href="/forgot-password" className="font-medium underline">
            Request a new reset link
          </Link>
          .
        </Alert>
      )}
    </AuthShell>
  );
}
