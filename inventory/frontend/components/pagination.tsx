"use client";

import { useEffect, useState } from "react";

/** Client-side paging for a list that is already loaded. */
export function usePagination<T>(items: T[], pageSize = 5) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));

  // If rows disappear (filter, refresh), never stay on a page that no longer exists.
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const start = (page - 1) * pageSize;

  return {
    page,
    setPage,
    totalPages,
    pageSize,
    pageItems: items.slice(start, start + pageSize),
    from: items.length ? start + 1 : 0,
    to: Math.min(start + pageSize, items.length),
    total: items.length,
  };
}

export type PaginationState = Pick<
  ReturnType<typeof usePagination>,
  "page" | "totalPages" | "from" | "to" | "total" | "pageSize" | "setPage"
>;

function pageList(page: number, totalPages: number): (number | "…")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push("…");
    out.push(p);
  });
  return out;
}

export function Pagination({ pg }: { pg: PaginationState }) {
  if (pg.total <= pg.pageSize) return null;

  const btn =
    "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <nav
      aria-label="Pagination"
      className="mt-4 flex flex-wrap items-center justify-between gap-3"
    >
      <p className="text-xs text-[#587176]">
        Showing {pg.from}–{pg.to} of {pg.total}
      </p>

      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          className={`${btn} bg-[#F2F7F8] text-[#587176] hover:bg-[#DCE7EA]`}
          disabled={pg.page === 1}
          onClick={() => pg.setPage(pg.page - 1)}
        >
          Previous
        </button>

        {pageList(pg.page, pg.totalPages).map((p, i) =>
          p === "…" ? (
            <span key={`gap-${i}`} className="px-1 text-xs text-[#587176]">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              aria-current={p === pg.page ? "page" : undefined}
              onClick={() => pg.setPage(p)}
              className={`${btn} ${
                p === pg.page
                  ? "bg-[#365f68] text-white"
                  : "bg-[#F2F7F8] text-[#587176] hover:bg-[#DCE7EA]"
              }`}
            >
              {p}
            </button>
          )
        )}

        <button
          type="button"
          className={`${btn} bg-[#F2F7F8] text-[#587176] hover:bg-[#DCE7EA]`}
          disabled={pg.page === pg.totalPages}
          onClick={() => pg.setPage(pg.page + 1)}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
