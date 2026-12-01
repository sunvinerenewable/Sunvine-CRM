import React, { useState } from 'react';

export function useListPage(items, filterKey = '', pageSize = 25) {
  const [selection, setSelection] = useState({ key: filterKey, page: 1 });
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(totalPages, selection.key === filterKey ? selection.page : 1);
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page, totalPages, start, total: items.length, pageSize,
    setPage: next => setSelection({ key: filterKey, page: Math.max(1, Math.min(totalPages, next)) })
  };
}

export default function ListPagination({ pagination }) {
  const { page, totalPages, start, total, pageSize, setPage } = pagination;
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="List pagination" className="flex flex-wrap items-center justify-end gap-3 text-sm text-secondary">
      <span>{start + 1}–{Math.min(total, start + pageSize)} of {total}</span>
      <button type="button" onClick={() => setPage(page - 1)} disabled={page === 1}
        className="min-h-[44px] px-3 rounded-lg border border-surface-container-high cursor-pointer disabled:opacity-40">Previous</button>
      <span>Page {page} / {totalPages}</span>
      <button type="button" onClick={() => setPage(page + 1)} disabled={page === totalPages}
        className="min-h-[44px] px-3 rounded-lg border border-surface-container-high cursor-pointer disabled:opacity-40">Next</button>
    </nav>
  );
}
