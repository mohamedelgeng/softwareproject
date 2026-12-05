import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "Admin" };

/** Administrator home (ACC-04). Dynamic SSR: role-checked on the server for every request. */
export default async function AdminHomePage() {
  const user = await requireUser({ roles: ["admin"] });
  return (
    <div>
      <PageHeader title={`Welcome, ${user.name}`} description="Administrator dashboard" />
      <Card
        title="Administration"
        description="Account management, moderators and providers, bookings, content reports and the audit log are added to this dashboard in the admin step of the work plan."
      />
    </div>
  );
}
