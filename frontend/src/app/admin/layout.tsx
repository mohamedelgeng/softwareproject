import type { ReactNode } from "react";
import { SectionNav } from "@/components/ui/section-nav";
import { requireUser } from "@/lib/server/session";

const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/accounts", label: "Accounts" },
  { href: "/admin/providers", label: "Providers" },
  { href: "/admin/bookings", label: "Bookings" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/audit", label: "Audit log" },
];

/** Every admin page: role-checked on the server, with the dashboard tabs (ACC-04, GEN-14). */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireUser({ roles: ["admin"] });
  return (
    <div>
      <SectionNav links={LINKS} root="/admin" label="Administration" />
      {children}
    </div>
  );
}
