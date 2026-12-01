export async function collectPages(loadPage, pageSize = 100) {
  const rows = [];
  const ids = new Set();
  let expectedTotal;

  for (;;) {
    const { items, total } = await loadPage(rows.length, pageSize);
    if (!Array.isArray(items) || !Number.isSafeInteger(total) || total < 0) {
      throw new Error('Invalid paginated response.');
    }
    if (expectedTotal === undefined) expectedTotal = total;
    if (total !== expectedTotal || rows.length + items.length > total) {
      throw new Error('Records changed during loading. Please refresh.');
    }
    for (const item of items) {
      if (item.id == null || ids.has(item.id)) {
        throw new Error('Records changed during loading. Please refresh.');
      }
      ids.add(item.id);
      rows.push(item);
    }
    if (rows.length === expectedTotal) return rows;
    if (!items.length) throw new Error('Incomplete paginated response.');
  }
}
