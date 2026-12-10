"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { refreshPost } from "@/app/blog/actions";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TextAreaField, TextField } from "@/components/ui/field";
import { ImagePicker } from "@/components/ui/image-picker";
import { api, ApiError } from "@/lib/api";
import { BODY_MAX, normalizeTag, readingTime, TAG_MAX, TAGS_MAX, TITLE_MAX, type Post, type PostStatus } from "@/lib/blog";
import { PostBody } from "./bits";

type Errors = { title?: string[]; body?: string[]; tags?: string[]; images?: string[]; general: string[] };
const FIELDS = ["title", "body", "tags", "images"] as const;

/** Destinations travellers write about, offered as one-click tags when the story mentions them. */
const PLACES = ["cairo", "dubai", "frankfurt", "london", "new york", "paris", "riyadh", "tokyo", "egypt", "france", "germany", "japan", "saudi arabia", "united kingdom", "united states", "united arab emirates"];

/**
 * BLG-08: up to five tags of at most 30 characters, stored lower-case. Type a tag and press
 * Enter or a comma; Backspace in the empty box removes the last one.
 */
function TagInput({ tags, onChange, errors, suggestions }: { tags: string[]; onChange: (tags: string[]) => void; errors?: string[]; suggestions: string[] }) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");
  const full = tags.length >= TAGS_MAX;

  function add(raw: string) {
    const tag = normalizeTag(raw);
    if (!tag) return;
    if (tag.length > TAG_MAX) return setProblem(`Tags can have at most ${TAG_MAX} characters.`);
    if (tags.includes(tag)) return setText("");
    if (full) return setProblem(`Use at most ${TAGS_MAX} tags.`);
    onChange([...tags, tag]);
    setText("");
    setProblem("");
  }

  const shown = [problem, ...(errors ?? [])].filter(Boolean);
  return (
    <div className="space-y-2">
      <label htmlFor="post-tags" className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">
        Tags
      </label>
      <div className={`flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border bg-surface px-2 py-1.5 focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15 ${shown.length ? "border-danger" : "border-line"}`}>
        {tags.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-1 pl-3 pr-1.5 text-xs text-accent-ink">
            #{tag}
            <button type="button" onClick={() => onChange(tags.filter((t) => t !== tag))} className="rounded-full p-0.5 hover:bg-accent/20" aria-label={`Remove tag ${tag}`}>
              <svg viewBox="0 0 20 20" className="h-3 w-3" aria-hidden>
                <path d="M6 6l8 8M14 6l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </span>
        ))}
        {!full && (
          <input
            id="post-tags"
            value={text}
            maxLength={TAG_MAX + 5}
            onChange={(e) => {
              setProblem("");
              if (e.target.value.endsWith(",")) add(e.target.value.slice(0, -1));
              else setText(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add(text);
              } else if (e.key === "Backspace" && !text && tags.length) onChange(tags.slice(0, -1));
            }}
            onBlur={() => add(text)}
            placeholder={tags.length ? "Add another" : "e.g. tokyo, street food"}
            aria-describedby="post-tags-hint"
            aria-invalid={shown.length > 0}
            className="h-8 min-w-32 flex-1 bg-transparent px-1.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none"
          />
        )}
      </div>
      <p id="post-tags-hint" className="text-xs text-muted">
        {tags.length}/{TAGS_MAX} · press Enter or a comma to add. Readers can click a tag to find similar stories.
      </p>
      {suggestions.length > 0 && !full && (
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          Suggested:
          {suggestions.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="rounded-full border border-dashed border-line px-2.5 py-0.5 hover:border-accent hover:text-accent-ink">
              + {s}
            </button>
          ))}
        </p>
      )}
      {shown.map((m) => (
        <p key={m} className="text-xs text-danger">
          {m}
        </p>
      ))}
    </div>
  );
}

/**
 * BLG-01, BLG-04, BLG-08, BLG-10: write a new post or edit one of your own. A post can be
 * saved as a Draft (private) or Published; a published post can be moved back to drafts.
 * Images follow the shared upload rule (GEN-08). Deleting asks for confirmation (GEN-03).
 */
export function PostEditor({ post, notice: initialNotice = "" }: { post?: Post; notice?: string }) {
  const router = useRouter();
  const initial = useMemo(() => ({ title: post?.title ?? "", body: post?.body ?? "", tags: post?.tags ?? [], images: post?.images ?? [] }), [post]);
  const [form, setForm] = useState(initial);
  const [status, setStatus] = useState<PostStatus | null>(post?.status ?? null);
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [saving, setSaving] = useState<"draft" | "published" | null>(null);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState(initialNotice);
  const [saved, setSaved] = useState(initial);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  // Warn before leaving the page with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const text = `${form.title} ${form.body}`.toLowerCase();
  const suggestions = PLACES.filter((p) => !form.tags.includes(p) && new RegExp(`\\b${p}\\b`).test(text)).slice(0, 4);

  function validate(): Errors {
    const found: Errors = { general: [] };
    if (!form.title.trim()) found.title = ["Give your story a title."];
    else if (form.title.trim().length > TITLE_MAX) found.title = [`Use at most ${TITLE_MAX} characters.`];
    if (!form.body.trim()) found.body = ["Write your story before saving it."];
    else if (form.body.length > BODY_MAX) found.body = [`Use at most ${BODY_MAX.toLocaleString()} characters.`];
    if (form.tags.length > TAGS_MAX) found.tags = [`Use at most ${TAGS_MAX} tags.`];
    return found;
  }

  async function save(target: PostStatus) {
    const found = validate();
    setErrors(found);
    setNotice("");
    if (FIELDS.some((f) => found[f])) {
      if (found.title || found.body) setTab("write");
      return;
    }
    setSaving(target);
    const payload = { title: form.title.trim(), body: form.body.trim(), tags: form.tags, images: form.images, status: target };
    try {
      const result = post
        ? await api<Post>(`/blog/posts/${post._id}`, { method: "PATCH", body: payload })
        : await api<Post>("/blog/posts", { method: "POST", body: payload });
      const listingsChanged = !post || status !== target;
      setSaved({ ...form, title: payload.title, body: payload.body });
      setForm((f) => ({ ...f, title: payload.title, body: payload.body }));
      setStatus(target);
      await refreshPost(result._id, listingsChanged || target === "published");
      if (target === "published") {
        router.push(`/blog/${result._id}`);
        return;
      }
      if (!post) {
        router.replace(`/blog/mine/${result._id}?saved=draft`);
        return;
      }
      setNotice(status === "published" ? "Moved to drafts. The story is no longer public." : "Draft saved. Only you can see it.");
      router.refresh();
    } catch (error) {
      if (!(error instanceof ApiError)) setErrors({ general: ["Could not save your story. Please try again."] });
      else {
        const mapped: Errors = { general: error.general([...FIELDS]) };
        for (const f of FIELDS) if (error.forField(f).length) mapped[f] = error.forField(f);
        setErrors(mapped);
      }
    } finally {
      setSaving(null);
    }
  }

  async function remove() {
    if (!post) return;
    setDeleting(true);
    try {
      await api(`/blog/posts/${post._id}`, { method: "DELETE" });
      setSaved(form); // nothing left to lose
      await refreshPost(post._id, true);
      router.push("/blog/mine");
      router.refresh();
    } catch (error) {
      setErrors({ general: error instanceof ApiError ? error.messages : ["Could not delete the story."] });
      setConfirmDelete(false);
      setDeleting(false);
    }
  }

  const busy = Boolean(saving) || uploading || deleting;
  const tabClass = (t: typeof tab) => `rounded-full px-4 py-1.5 text-sm transition-colors ${tab === t ? "bg-brand text-on-brand" : "text-muted hover:text-ink"}`;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        {post?.hidden && <Alert tone="warning" title="Hidden by an admin">This story was hidden after a report. Only you can see it; readers cannot.</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
        <ErrorList messages={errors.general} />

        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex rounded-full border border-line bg-surface p-1" role="tablist" aria-label="Editor view">
            <button type="button" role="tab" aria-selected={tab === "write"} className={tabClass("write")} onClick={() => setTab("write")}>
              Write
            </button>
            <button type="button" role="tab" aria-selected={tab === "preview"} className={tabClass("preview")} onClick={() => setTab("preview")}>
              Preview
            </button>
          </div>
          <p className="text-xs text-muted" aria-live="polite">
            {dirty ? "Unsaved changes" : post ? "All changes saved" : ""}
          </p>
        </div>

        {tab === "write" ? (
          <div className="space-y-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-7">
            <TextField
              label="Title"
              value={form.title}
              maxLength={TITLE_MAX}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              errors={errors.title}
              placeholder="Three days of ramen and rain in Tokyo"
              hint={`${form.title.length}/${TITLE_MAX}`}
              className="h-14 font-display text-xl"
            />
            <TextAreaField
              label="Your story"
              rows={18}
              maxLength={BODY_MAX}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              errors={errors.body}
              placeholder={"Where did you go, and what made it worth it?\n\nLeave a blank line between paragraphs."}
              className="text-[0.95rem] leading-7"
            />
          </div>
        ) : (
          <div className="space-y-6 rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-10">
            <p className="text-xs uppercase tracking-[0.16em] text-accent-ink">Preview · {form.body.trim() ? readingTime(form.body) : "nothing written yet"}</p>
            <h2 className="font-display text-4xl font-semibold tracking-tight">{form.title.trim() || "Untitled story"}</h2>
            {form.tags.length > 0 && (
              <p className="flex flex-wrap gap-2">
                {form.tags.map((t) => (
                  <span key={t} className="rounded-full border border-line px-3 py-1 text-xs text-muted">
                    #{t}
                  </span>
                ))}
              </p>
            )}
            {form.body.trim() ? <PostBody body={form.body} /> : <p className="text-muted">Your story will appear here.</p>}
          </div>
        )}
      </div>

      <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
        <section className="space-y-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Publishing</h2>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${status === "published" ? "bg-accent-soft text-accent-ink" : "bg-surface-2 text-muted ring-1 ring-line"}`}>
              {status === "published" ? "Published" : status === "draft" ? "Draft" : "Not saved yet"}
            </span>
          </div>
          <p className="text-sm text-muted">
            {status === "published" ? "Readers can find this story in the journal, in search and on your author page." : "Drafts are private. Publish when you are ready for readers to see it."}
          </p>
          <div className="flex flex-col gap-2">
            {status === "published" ? (
              <>
                <Button onClick={() => void save("published")} loading={saving === "published"} disabled={busy}>
                  Save changes
                </Button>
                <Button variant="secondary" onClick={() => void save("draft")} loading={saving === "draft"} disabled={busy}>
                  Move to drafts
                </Button>
              </>
            ) : (
              <>
                <Button onClick={() => void save("published")} loading={saving === "published"} disabled={busy}>
                  Publish
                </Button>
                <Button variant="secondary" onClick={() => void save("draft")} loading={saving === "draft"} disabled={busy}>
                  Save draft
                </Button>
              </>
            )}
          </div>
        </section>

        <section className="space-y-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
          <TagInput tags={form.tags} onChange={(tags) => setForm((f) => ({ ...f, tags }))} errors={errors.tags} suggestions={suggestions} />
          <ImagePicker id="post-images" label="Photos" images={form.images} onChange={(images) => setForm((f) => ({ ...f, images }))} onUploadingChange={setUploading} errors={errors.images} columns="grid-cols-3" />
          <p className="text-xs text-muted">The first photo becomes the cover. Without photos, a story tagged with a destination we know gets that city as its cover.</p>
        </section>

        {post && (
          <button type="button" onClick={() => setConfirmDelete(true)} disabled={busy} className="w-full rounded-full px-4 py-2 text-sm text-danger hover:bg-danger-soft disabled:opacity-60">
            Delete this story
          </button>
        )}
      </aside>

      <ConfirmDialog open={confirmDelete} title="Delete this story?" confirmLabel="Delete story" onConfirm={() => void remove()} onCancel={() => setConfirmDelete(false)} loading={deleting}>
        The story, its likes and all of its comments will be removed for good. This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}
