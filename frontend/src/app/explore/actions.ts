"use server";

import { revalidatePath } from "next/cache";

/**
 * Public itinerary pages use ISR (description §9). After the owner edits an itinerary or
 * changes its visibility, its cached page is dropped so the change shows straight away;
 * making it Private therefore removes it immediately (ITN-20). Only a cache entry is
 * invalidated: the next visit re-reads the itinerary from the backend, which decides
 * what is public.
 */
export async function refreshPublicItinerary(id: string): Promise<void> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return;
  revalidatePath(`/explore/${id}`);
}
