"use client";
import { useState } from "react";
import { Button } from "./Button";
const size = 50;
export function useRowPage(rows) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(rows.length / size);
  const current = Math.max(0, Math.min(page, pages - 1));
  return {
    visible: rows.slice(current * size, (current + 1) * size),
    reset: () => setPage(0),
    pager: pages > 1 && (
      <div className="flex flex-wrap items-center justify-end gap-3 p-3 text-sm">
        <Button variant="outline" disabled={!current} onClick={() => setPage(current - 1)}>
          Previous
        </Button>
        <span aria-live="polite">
          Page {current + 1} of {pages}
        </span>
        <Button
          variant="outline"
          disabled={current + 1 === pages}
          onClick={() => setPage(current + 1)}
        >
          Next
        </Button>
      </div>
    ),
  };
}
