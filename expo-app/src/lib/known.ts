import type { StoreId } from './data.ts';

/** What a barcode was the last time the shopper added it. */
export type KnownProduct = { name: string; price: number; cardPrice: number | null; seen: string };
export type KnownProducts = Record<string, KnownProduct>;

const MAX_KNOWN = 500;

/** Prices differ between shops, so each shop's products are kept apart. */
export const productKey = (store: StoreId, barcode: string) => `${store}:${barcode}`;

/** Keeps the product, and drops the ones not seen for longest when there are too many. */
export function remember(
  known: KnownProducts,
  key: string,
  product: KnownProduct,
  max = MAX_KNOWN,
): KnownProducts {
  const entries = Object.entries({ ...known, [key]: product });
  if (entries.length <= max) return Object.fromEntries(entries);
  entries.sort(([, a], [, b]) => b.seen.localeCompare(a.seen));
  return Object.fromEntries(entries.slice(0, max));
}
