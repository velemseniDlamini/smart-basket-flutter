export type Store = {
  id: string;
  name: string;
  /** The savings card this store accepts. Null for a shop the shopper added. */
  cardProgram: ProgramId | null;
  /** For a shop the shopper added: they have its savings card. */
  hasCard?: boolean;
};

/** Plain names only: the app is independent and doesn't use the shops' logos. */
export const stores: Store[] = [
  { id: 'shoprite', name: 'Shoprite', cardProgram: 'shopriteXtraSavings' },
  { id: 'spar', name: 'SPAR', cardProgram: 'sparRewards' },
];

export const INDEPENDENT_NOTICE =
  'Smart Basket is an independent app. It is not connected to, or approved by, any shop. ' +
  'Shop and card names belong to their owners.';

/** Adds a shopper's own shop, unless that name is already there. */
export function addShop(shops: Store[], name: string, hasCard: boolean, id: string): Store[] {
  const clean = name.trim().replace(/\s+/g, ' ');
  const taken = [...stores, ...shops].some((s) => s.name.toLowerCase() === clean.toLowerCase());
  return !clean || taken ? shops : [...shops, { id, name: clean, cardProgram: null, hasCard }];
}

export const storeCardName = (store: Store) =>
  store.cardProgram ? programs[store.cardProgram].label : `${store.name} card`;
/** True when the shopper can pay this store's card prices. */
export const acceptsCard = (store: Store, cards: SavingsCard[]) =>
  store.cardProgram ? cards.some((card) => card.program === store.cardProgram) : !!store.hasCard;

export type Category = { name: string; emoji: string; tint: string };

export const categories: Category[] = [
  { name: 'Dairy', emoji: '🥛', tint: '#E3F2FD' },
  { name: 'Bakery', emoji: '🍞', tint: '#FFF3E0' },
  { name: 'Fruit & Veg', emoji: '🥦', tint: '#E8F5E9' },
  { name: 'Meat', emoji: '🍗', tint: '#FFEBEE' },
  { name: 'Pantry', emoji: '🥫', tint: '#FFF8E1' },
  { name: 'Drinks', emoji: '🧃', tint: '#F3E5F5' },
  { name: 'Household', emoji: '🧽', tint: '#E0F7FA' },
  { name: 'Personal care', emoji: '🧴', tint: '#FCE4EC' },
];

/** A common grocery item, suggested for the shopping list. */
export type CatalogProduct = {
  name: string;
  size: string;
  category: string;
  emoji: string;
};

const item = (name: string, size: string, category: string, emoji: string) => ({
  name,
  size,
  category,
  emoji,
});

export const catalog: CatalogProduct[] = [
  item('Full cream milk', '2 L', 'Dairy', '🥛'),
  item('Large eggs', '18 pack', 'Dairy', '🥚'),
  item('Cheddar cheese', '900 g', 'Dairy', '🧀'),
  item('Plain yoghurt', '1 kg', 'Dairy', '🥣'),
  item('Butter', '500 g', 'Dairy', '🧈'),
  item('White bread', '700 g', 'Bakery', '🍞'),
  item('Brown bread', '700 g', 'Bakery', '🍞'),
  item('Bread rolls', '6 pack', 'Bakery', '🥯'),
  item('Bananas', 'per kg', 'Fruit & Veg', '🍌'),
  item('Apples', '1.5 kg', 'Fruit & Veg', '🍎'),
  item('Potatoes', '2 kg', 'Fruit & Veg', '🥔'),
  item('Tomatoes', '1 kg', 'Fruit & Veg', '🍅'),
  item('Onions', '2 kg', 'Fruit & Veg', '🧅'),
  item('Chicken portions', '2 kg', 'Meat', '🍗'),
  item('Beef mince', '500 g', 'Meat', '🥩'),
  item('Boerewors', '1 kg', 'Meat', '🌭'),
  item('Maize meal', '5 kg', 'Pantry', '🌽'),
  item('Rice', '2 kg', 'Pantry', '🍚'),
  item('White sugar', '2.5 kg', 'Pantry', '🍬'),
  item('Sunflower oil', '2 L', 'Pantry', '🫗'),
  item('Baked beans', '410 g', 'Pantry', '🥫'),
  item('Rooibos tea', '80 bags', 'Drinks', '🍵'),
  item('Instant coffee', '200 g', 'Drinks', '☕'),
  item('Orange juice', '2 L', 'Drinks', '🧃'),
  item('Washing powder', '2 kg', 'Household', '🧺'),
  item('Dishwashing liquid', '750 ml', 'Household', '🧽'),
  item('Toilet paper', '9 rolls', 'Household', '🧻'),
  item('Toothpaste', '100 ml', 'Personal care', '🪥'),
  item('Bath soap', '4 pack', 'Personal care', '🧼'),
  item('Body lotion', '400 ml', 'Personal care', '🧴'),
];

export type ProgramId = 'shopriteXtraSavings' | 'sparRewards' | 'other';

export const programs: Record<ProgramId, { label: string; color: string; dark: string }> = {
  shopriteXtraSavings: { label: 'Shoprite Xtra Savings', color: '#00796B', dark: '#004D40' },
  sparRewards: { label: 'SPAR Rewards', color: '#1565C0', dark: '#0D3C78' },
  other: { label: 'Other card', color: '#37474F', dark: '#242E33' },
};

export type SavingsCard = { id: string; program: ProgramId; number: string; nickname: string };

export const cardTitle = (card: SavingsCard) => card.nickname || programs[card.program].label;
/** Card number grouped in fours for readability. */
export const formatCardNumber = (number: string) => number.replace(/(.{4})(?=.)/g, '$1 ');
export const maskCardNumber = (number: string) =>
  number.length <= 4 ? number : `•••• ${number.slice(-4)}`;
