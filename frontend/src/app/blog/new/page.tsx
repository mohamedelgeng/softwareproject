import type { Metadata } from "next";
import { PostEditor } from "@/components/blog/post-editor";
import { PageHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "Write a story" };

/** BLG-01: write a new post. Travellers only; guests sign in first and come back (ACC-10). */
export default async function NewStoryPage() {
  await requireUser({ roles: ["user"] });
  return (
    <div>
      <PageHeader eyebrow="Journal" title="Write a story" description="Tell other travellers about a trip: what you saw, where you stayed, what you ate and what you would do differently." />
      <PostEditor />
    </div>
  );
}
