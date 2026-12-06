import "server-only";
import type { Airport } from "../flights";
import type { Page } from "../types";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

/**
 * The read-only airport list (FLT-02). Public data, cached for an hour so search pages
 * do not refetch it on every request.
 */
export async function getAirports(): Promise<Airport[]> {
  const airports: Airport[] = [];
  for (let page = 1; page <= 20; page++) {
    const response = await fetch(`${BACKEND_URL}/api/reference-data/airports?page=${page}&limit=10`, { next: { revalidate: 3600 } });
    if (!response.ok) break;
    const data = (await response.json()) as Page<Airport>;
    airports.push(...data.items);
    if (page >= data.totalPages) break;
  }
  return airports;
}
