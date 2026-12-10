import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/card";

export const metadata: Metadata = { title: "No access" };

/** Where role-protected pages send accounts without the right role (ACC-11). */
export default function ForbiddenPage() {
  return <StatusMessage eyebrow="No access" title="You don't have access to this page" description="This area is for a different type of account. If you think this is a mistake, contact an administrator." actions={<ButtonLink href="/">Go to the home page</ButtonLink>} />;
}
