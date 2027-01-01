import { labelPrice, mentionsSaving, type LabelPrice } from './cardDeal.ts';

export type ScannedProduct = LabelPrice & { name: string };
export type ScanResult = {
  products: ScannedProduct[];
  text: string;
  /** The photo shows a saving, but it isn't clear which product it belongs to. */
  unclearSaving: boolean;
};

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
    const { normal_price: normal, card_price: card } = raw;
    const deal = typeof normal === 'number' && typeof card === 'number' && card > 0 && card < normal;
    products.push({ name, price: deal ? normal : raw.price, cardPrice: deal ? card : null });
  }
  const text = typeof data.recognized_text === 'string' ? data.recognized_text.trim() : '';
  const noDeal = products.every((product) => product.cardPrice === null);
  // The label's wording belongs to the product only when there is just one.
  if (noDeal && products.length === 1) {
    Object.assign(products[0], labelPrice(products[0].price, text));
  }
  return { products, text, unclearSaving: noDeal && products.length > 1 && mentionsSaving(text) };
}
