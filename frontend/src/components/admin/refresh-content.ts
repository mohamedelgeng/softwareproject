import { refreshPost } from "@/app/blog/actions";
import { refreshPublicItinerary } from "@/app/explore/actions";
import type { ContentType } from "@/lib/admin";

/** After content is hidden or deleted, drop the cached public pages that show it (ISR, description §9). */
export async function refreshContent(type: ContentType, id: string, postId?: string | null): Promise<void> {
  if (type === "post") await refreshPost(id, true);
  else if (type === "comment" && postId) await refreshPost(postId);
  else if (type === "itinerary") await refreshPublicItinerary(id);
}
