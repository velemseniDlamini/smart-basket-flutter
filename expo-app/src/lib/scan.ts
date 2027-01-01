export type ScannedProduct = { name: string; price: number };
export type ScanResult = { products: ScannedProduct[]; text: string };

/**
 * Label wording that the reader can return as if it were a product: savings,
 * old prices and unit prices. None of these is what the shopper pays.
 */
const NOT_A_PRODUCT =
  /^(you\s+)?(save|saving|savings|was|now|per|each|only|price|total|subtotal|vat|from|off|any \d+ for|buy any \d+ for)\b[\s:.\-]*(r|rs|per|kg|g|l|ml|litre|liter|100\s?g|100\s?ml|each|up to|\d|[\s.,:/-])*$/i;

export function isProductName(name: string) {
  return /[a-z]{2}/i.test(name) && !NOT_A_PRODUCT.test(name);
}

/** Turns the analysis server's response into products a shopper can review. */
export function parseScanResponse(body: unknown): ScanResult {
  const data = (body ?? {}) as Record<string, unknown>;
  if (!Array.isArray(data.products)) throw new Error('The image analysis response was invalid.');
  const seen = new Set<string>();
  const products: ScannedProduct[] = [];
  for (const raw of data.products as Record<string, unknown>[]) {
    if (typeof raw?.name !== 'string' || typeof raw.price !== 'number') continue;
    const name = raw.name.replace(/^[#*\s]+|[*\s]+$/g, '').replace(/\s+/g, ' ');
    const key = name.toLowerCase();
    if (!isProductName(name) || !(raw.price > 0) || seen.has(key)) continue;
    seen.add(key);
    products.push({ name, price: raw.price });
  }
  return {
    products,
    text: typeof data.recognized_text === 'string' ? data.recognized_text.trim() : '',
  };
}
