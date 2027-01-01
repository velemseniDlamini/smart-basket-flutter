/** Names are unique in the list, whatever their capitals. */
export type ListItem = { name: string; done: boolean };

/** Adds an item to the end. One that is already there is only unticked. */
export function addToList(list: ListItem[], name: string): ListItem[] {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) return list;
  const same = (item: ListItem) => item.name.toLowerCase() === clean.toLowerCase();
  if (!list.some(same)) return [...list, { name: clean, done: false }];
  return list.map((item) => (same(item) ? { ...item, done: false } : item));
}
