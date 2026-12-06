import Link from "next/link";

/**
 * Previous/next links that keep the other query parameters (GEN-05, page size 10).
 * `params` are the current search parameters; `pageKey` names the page parameter.
 */
export function Pagination({
  basePath,
  params,
  page,
  totalPages,
  pageKey = "page",
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  totalPages: number;
  pageKey?: string;
}) {
  if (totalPages <= 1) return null;
  const href = (target: number) => {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "" && k !== pageKey) query.set(k, v);
    query.set(pageKey, String(target));
    return `${basePath}?${query.toString()}`;
  };
  const link = "rounded-lg border border-line bg-surface px-3 py-1.5 text-sm hover:bg-page";
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-2 pt-2">
      {page > 1 ? (
        <Link href={href(page - 1)} className={link}>
          Previous
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm text-muted">
        Page {page} of {totalPages}
      </span>
      {page < totalPages ? (
        <Link href={href(page + 1)} className={link}>
          Next
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
