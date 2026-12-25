/** Refresh the sibling list before submitting a move against the order the user saw. */
export async function moveSibling<T extends { id: number }>(
  displayed: T[],
  id: number,
  direction: -1 | 1,
  signal: AbortSignal,
  load: () => Promise<T[]>,
  save: (ids: number[]) => Promise<{ data: T[] }>,
): Promise<{ items: T[]; changed: boolean }> {
  const items = await load();
  signal.throwIfAborted();
  if (items.length !== displayed.length || items.some((item, index) => item.id !== displayed[index]?.id)) {
    return { items, changed: true };
  }

  const ids = items.map((item) => item.id);
  const from = ids.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= ids.length) return { items, changed: true };
  ids.splice(from, 1);
  ids.splice(to, 0, id);
  const response = await save(ids);
  return { items: response.data, changed: false };
}
