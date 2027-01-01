export type BasketItem = { name: string; price: number; quantity: number };

/** Amounts are added up in cents so long baskets don't pick up rounding errors. */
const cents = (amount: number) => Math.round(amount * 100);

export const formatZar = (amount: number) => `R${amount.toFixed(2)}`;
export const lineTotal = (item: BasketItem) => (cents(item.price) * item.quantity) / 100;
export const basketTotal = (items: BasketItem[]) =>
  items.reduce((sum, item) => sum + cents(item.price) * item.quantity, 0) / 100;

/**
 * Adds one of a product. The same product at the same price raises the quantity;
 * a different price stays a separate line so neither amount is lost.
 */
export function addToBasket(items: BasketItem[], name: string, price: number): BasketItem[] {
  const index = items.findIndex(
    (item) => item.name.toLowerCase() === name.toLowerCase() && cents(item.price) === cents(price),
  );
  if (index === -1) return [...items, { name, price, quantity: 1 }];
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
