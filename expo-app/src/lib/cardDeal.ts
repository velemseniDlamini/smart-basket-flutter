import { cents } from './basket.ts';

/** What a label costs without a savings card, and with one (null if the same). */
export type LabelPrice = { price: number; cardPrice: number | null };

// The reader writes small raised cents as "34.99", "34,99", "34^99" or "34 99".
const AMOUNT = String.raw`(\d{1,5}(?:[.,^ ]\d{2})?)(?![\d%]|[.,^]\d)`;
// The "R" is required, so "SWIPE & SAVE 22.99" isn't read as a R22.99 saving.
const SAVING = new RegExp(String.raw`\bsave\s*:?\s*r\s*${AMOUNT}`, 'i');
const NORMAL = new RegExp(
  String.raw`\b(?:normal(?:ly)?(?:\s+price)?|regular\s+price|was|without\s+(?:a\s+|your\s+)?card)\b[\s:]*r?\s*${AMOUNT}`,
  'i',
);
// The large price on these labels is the one paid with a card.
const WITH_CARD = /\bwith\s+(?:\w+\s+){0,3}card\b|\bcard\s+price\b|\bswipe\s*(?:&|and)\s*save\b/i;
const CARD = new RegExp(String.raw`${WITH_CARD.source}|\bxtra\s+savings\b`, 'i');
// "Buy 2 save R10" or "any 3 for R50" is not a saving on each item.
const MULTI_BUY = /\b(?:buy|any)\s+(?:any\s+)?\d+\b|\b\d+\s+for\b/i;

const amount = (match: RegExpMatchArray | null) =>
  match ? Number(match[1].replace(/[,^ ]/, '.')) : null;

/** True when a label offers a saving, so a card price is expected. */
export const mentionsSaving = (text: string) => SAVING.test(text) || CARD.test(text);

/**
 * Works out both prices from the price the reader found and the label's wording.
 *
 * A Shoprite card label prints the reduced price large, with "SAVE R7" beside it
 * and "NORMAL PRICE: 29.99" below. The saving is already off that price, so it is
 * only subtracted when the label doesn't show the reduced price itself.
 */
export function labelPrice(shown: number, text: string): LabelPrice {
  const saving = amount(text.match(SAVING)) ?? 0;
  const normal = amount(text.match(NORMAL));
  const same = { price: shown, cardPrice: null };
  if (!mentionsSaving(text) || MULTI_BUY.test(text)) return same;

  if (normal !== null && cents(normal) > cents(shown)) return { price: normal, cardPrice: shown };
  if (!saving) return same;
  if (normal === null && WITH_CARD.test(text)) {
    return { price: (cents(shown) + cents(saving)) / 100, cardPrice: shown };
  }
  if (cents(saving) >= cents(shown)) return same;
  return { price: shown, cardPrice: (cents(shown) - cents(saving)) / 100 };
}
