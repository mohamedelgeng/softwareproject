"use server";

import { revalidatePath } from "next/cache";

/**
 * Post pages use ISR (description §9). After a like, a comment or an edit by the author,
 * the post's cached page is dropped so the next visitor sees the change. When `listings` is
 * set (a post was published, unpublished or deleted), the home page's "From the journal"
 * section is refreshed too. Only cache entries are invalidated: the next visit re-reads the
 * post from the backend, which decides what is published.
 */
export async function refreshPost(id: string, listings = false): Promise<void> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return;
  revalidatePath(`/blog/${id}`);
  if (listings) revalidatePath("/");
}
