/** `price` is paid without a savings card, `cardPrice` with one. */
export type BasketItem = {
  name: string;
  price: number;
  quantity: number;
  /** Null or missing when a card makes no difference. */
  cardPrice?: number | null;
};

/** Amounts are added up in cents so long baskets don't pick up rounding errors. */
export const cents = (amount: number) => Math.round(amount * 100);

export const formatZar = (amount: number) => `R${amount.toFixed(2)}`;
/** What one of an item costs, with or without a savings card. */
export const unitPrice = (item: BasketItem, withCard: boolean) =>
  withCard ? (item.cardPrice ?? item.price) : item.price;
export const lineTotal = (item: BasketItem, withCard: boolean) =>
  (cents(unitPrice(item, withCard)) * item.quantity) / 100;
export const basketTotal = (items: BasketItem[], withCard: boolean) =>
  items.reduce((sum, item) => sum + cents(unitPrice(item, withCard)) * item.quantity, 0) / 100;

/**
 * Adds one of a product. The same product at the same prices raises the quantity;
 * a different price stays a separate line so neither amount is lost.
 */
export function addToBasket(
  items: BasketItem[],
  name: string,
  price: number,
  cardPrice: number | null = null,
): BasketItem[] {
  const index = items.findIndex(
    (item) =>
      item.name.toLowerCase() === name.toLowerCase() &&
      cents(item.price) === cents(price) &&
      cents(unitPrice(item, true)) === cents(cardPrice ?? price),
  );
  if (index === -1) return [...items, { name, price, cardPrice, quantity: 1 }];
  return setQuantity(items, index, items[index].quantity + 1);
}

export function setQuantity(items: BasketItem[], index: number, quantity: number): BasketItem[] {
  if (quantity <= 0) return items.filter((_, i) => i !== index);
  return items.map((item, i) => (i === index ? { ...item, quantity } : item));
}

/** Reads a price typed by a shopper, such as "18.99", "18,99" or "R 18". */
export function parsePrice(text: string): number | null {
  const cleaned = text.trim().replace(/^r\s*/i, '').replace(',', '.');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(cleaned)) return null;
  const price = Number(cleaned);
  return price > 0 ? price : null;
}
