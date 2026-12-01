export function createReadTracker() {
  let revision = 0;
  return {
    begin: () => ++revision,
    invalidate: () => ++revision,
    isCurrent: ticket => ticket === revision
  };
}

export function reconcileRows(previous, incoming) {
  if (!Array.isArray(incoming)) throw new Error('Invalid database response.');
  if (Array.isArray(previous) && previous.length === incoming.length &&
      previous.every((row, index) => JSON.stringify(row) === JSON.stringify(incoming[index]))) {
    return previous;
  }
  return incoming;
}

export function requireSaved(result, fallback) {
  if (!result?.success) throw new Error(result?.error || fallback);
  return result;
}
