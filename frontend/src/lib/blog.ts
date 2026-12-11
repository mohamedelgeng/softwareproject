import { DESTINATION_PHOTOS, type DestinationPhoto } from "./destinations";

export type PostStatus = "draft" | "published";

/** A post author as populated by the backend; deactivated accounts are filtered out. */
export type PostAuthor = { _id: string; name: string; createdAt: string; status?: string };

/** A blog post as returned by the backend (BLG-01). `authorId` is populated on public endpoints. */
export type Post = {
  _id: string;
  authorId: string;
  title: string;
  body: string;
  status: PostStatus;
  tags: string[];
  images: string[];
  likes: string[];
  likeCount: number;
  commentCount: number;
  hidden: boolean;
  createdAt: string;
  updatedAt: string;
  /** BLG-13: the author's attached public itinerary, if any. */
  itinerary?: ItineraryCard | null;
};

/** BLG-13: summary of a public itinerary attached to a post. */
export type ItineraryCard = { id: string; title: string; countryCodes: string[]; startDate: string; dayCount: number; cities: string[]; image: string | null };
export type PublicPost = Omit<Post, "authorId"> & { authorId: PostAuthor };

export type Comment = {
  _id: string;
  postId: string;
  body: string;
  authorId: { _id: string; name: string } | string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
};

/** GET /blog/posts/:id: the post, plus one page of comments in chronological order (BLG-02, BLG-05). */
export type PostPage = PublicPost & {
  comments: Comment[];
  commentPage: { page: number; limit: number; totalItems: number; totalPages: number };
};

export const TITLE_MAX = 150;
export const BODY_MAX = 50000;
export const COMMENT_MAX = 500;
export const TAG_MAX = 30;
export const TAGS_MAX = 5;

/** Tags are stored trimmed and lower-case (BLG-08). */
export const normalizeTag = (tag: string) => tag.trim().replace(/^#/, "").replace(/\s+/g, " ").toLowerCase();

/** The comment author's id, whether or not the backend populated it. */
export const commentAuthorId = (c: Comment) => (typeof c.authorId === "string" ? c.authorId : c.authorId?._id);

/** "2026-12-08T10:00:00Z" -> "8 December 2026". UTC, so server and browser agree. */
export function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** "Member since December 2026". */
export function monthYear(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Paragraphs of a plain-text post: blank lines separate paragraphs, single line breaks are kept. */
export function paragraphs(body: string): string[] {
  return body
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** The first ~180 characters of the body, cut at a word boundary (BLG-09 shows an excerpt). */
export function excerpt(body: string, length = 180): string {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= length) return text;
  const cut = text.slice(0, length);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 80 ? cut.lastIndexOf(" ") : length).replace(/[,.;:!?-]+$/, "")}…`;
}

/** Estimated reading time at about 220 words a minute. */
export function readingTime(body: string): string {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 220))} min read`;
}

/** Names travellers use in tags for each destination we have a photo of. */
const PLACE_ALIASES: Record<string, string[]> = {
  cairo: ["cairo", "egypt", "giza", "pyramids"],
  dubai: ["dubai", "uae", "united arab emirates", "emirates"],
  frankfurt: ["frankfurt", "germany"],
  london: ["london", "uk", "united kingdom", "england", "britain"],
  new_york: ["new york", "new york city", "nyc", "usa", "united states", "manhattan"],
  paris: ["paris", "france"],
  riyadh: ["riyadh", "saudi arabia", "saudi", "ksa"],
  tokyo: ["tokyo", "japan"],
};

/**
 * A destination photo for a post without its own images, chosen from its tags or title
 * (e.g. a post tagged "japan" gets Tokyo). Returns undefined when nothing matches.
 */
export function photoForPost(post: { tags: string[]; title: string }): DestinationPhoto | undefined {
  const tags = post.tags.map((t) => t.toLowerCase());
  const title = ` ${post.title.toLowerCase().replace(/[^a-z\s]/g, " ")} `;
  for (const photo of DESTINATION_PHOTOS) {
    const names = PLACE_ALIASES[photo.cityCode] ?? [];
    if (tags.some((t) => names.includes(t))) return photo;
  }
  for (const photo of DESTINATION_PHOTOS) {
    const names = PLACE_ALIASES[photo.cityCode] ?? [];
    if (names.some((n) => n.length > 3 && title.includes(` ${n} `))) return photo;
  }
  return undefined;
}
