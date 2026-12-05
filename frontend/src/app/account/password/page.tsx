import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { homeFor, safeNext } from "@/lib/navigation";
import { requireUser } from "@/lib/server/session";
import { PasswordForm } from "../password-form";

export const metadata: Metadata = { title: "Set a new password" };

/**
 * ACC-07a, ACC-13: accounts given a temporary password by an administrator must choose
 * their own before using the app. The backend blocks other actions until then.
 */
export default async function ForcedPasswordPage({ searchParams }: PageProps<"/account/password">) {
  const user = await requireUser({ allowPasswordChange: true });
  if (!user.mustChangePassword) redirect(homeFor(user.role));
  const next = safeNext((await searchParams).next);

  return (
    <div className="mx-auto max-w-md space-y-4">
      <Alert tone="warning" title="Choose a new password">
        An administrator set a temporary password for this account. Replace it with your own to continue.
      </Alert>
      <Card title="Set a new password">
        <PasswordForm next={next} submitLabel="Save new password" />
      </Card>
    </div>
  );
}
