import type { Metadata } from "next";
import { NotificationList } from "@/components/layout/notification-list";
import { Alert } from "@/components/ui/alert";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import type { AppNotification } from "@/lib/admin";
import { backendFetch, requireUser } from "@/lib/server/session";
import type { Page } from "@/lib/types";

export const metadata: Metadata = { title: "Notifications" };

/** GEN-01: every notification of the signed-in account, newest first, ten per page. Dynamic SSR. */
export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const user = await requireUser();
  const q = await searchParams;
  const page = Math.max(1, Number.parseInt(String(q.page ?? ""), 10) || 1);
  const result = await backendFetch<Page<AppNotification> & { unreadCount: number }>(`/notifications?page=${page}&limit=10`);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader eyebrow="Inbox" title="Notifications" description="Booking confirmations, cancellations and refunds, schedule changes and account notices." />
      {!result.ok ? (
        <Alert tone="error">{result.messages[0] ?? "Notifications could not be loaded."}</Alert>
      ) : result.data.items.length === 0 ? (
        <EmptyState title="No notifications yet" description="You will be notified here when something changes in your bookings or account." />
      ) : (
        <>
          <NotificationList key={`${page}-${result.data.unreadCount}`} items={result.data.items} unread={result.data.unreadCount} role={user.role} />
          <Pagination basePath="/notifications" params={{}} page={result.data.page} totalPages={result.data.totalPages} />
        </>
      )}
    </div>
  );
}
