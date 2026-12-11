import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AttachItinerary } from "@/components/blog/attach-itinerary";
import { PostEditor } from "@/components/blog/post-editor";
import { PageHeader } from "@/components/ui/card";
import type { Post } from "@/lib/blog";
import { backendFetch, requireUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "Edit story" };

/** BLG-04: the author edits one of their own posts, in any state. SSR per request. */
export default async function EditStoryPage({ params, searchParams }: PageProps<"/blog/mine/[id]">) {
  await requireUser({ roles: ["user"] });
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const [result, mine] = await Promise.all([backendFetch<Post>(`/blog/me/posts/${id}`), myPublicItineraries()]);
  // Someone else's post is treated as missing rather than revealing that it exists.
  if (!result.ok) notFound();
  const post = result.data;
  const justCreated = (await searchParams).saved === "draft";

  return (
    <div>
      <PageHeader
        eyebrow="Journal"
        title="Edit story"
        description={
          <>
            <Link href="/blog/mine" className="underline-offset-2 hover:text-ink hover:underline">
              My stories
            </Link>
            {post.status === "published" && !post.hidden && (
              <>
                {" · "}
                <Link href={`/blog/${post._id}`} className="underline-offset-2 hover:text-ink hover:underline">
                  View the published story
                </Link>
              </>
            )}
          </>
        }
      />
      <PostEditor key={post._id} post={post} notice={justCreated ? "Draft saved. Only you can see it." : ""} />
      <div className="mt-8">
        <AttachItinerary postId={post._id} current={post.itinerary ?? null} options={mine} />
      </div>
    </div>
  );
}

type MineItem = { _id: string; title: string; visibility: string; hidden?: boolean; days: unknown[] };

/** BLG-13: the author's public itineraries (up to 50), the ones a story can link to. */
async function myPublicItineraries() {
  const found: Array<{ id: string; title: string; dayCount: number }> = [];
  for (let page = 1; page <= 5; page++) {
    const result = await backendFetch<{ items: MineItem[]; totalPages: number }>(`/itineraries/me?page=${page}&limit=10`);
    if (!result.ok) break;
    for (const it of result.data.items) if (it.visibility === "public" && !it.hidden) found.push({ id: it._id, title: it.title, dayCount: it.days.length });
    if (page >= result.data.totalPages) break;
  }
  return found;
}
