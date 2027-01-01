export type StoreId = 'shoprite' | 'spar';

export type Store = {
  id: StoreId;
  name: string;
  description: string;
  websiteUrl: string;
  websiteLabel: string;
  /** Official search page; null when the store has no searchable catalogue. */
  searchUrl: string | null;
  specialsUrl: string;
  /** The savings card this store accepts. */
  cardProgram: ProgramId;
};

export const stores: Store[] = [
  {
    id: 'shoprite',
    name: 'Shoprite',
    description: 'Low prices you can trust',
    websiteUrl: 'https://www.shoprite.co.za',
    websiteLabel: 'shoprite.co.za',
    searchUrl: 'https://www.shoprite.co.za/search?Search=',
    specialsUrl: 'https://www.shoprite.co.za/specials',
    cardProgram: 'shopriteXtraSavings',
  },
  {
    id: 'spar',
    name: 'SPAR',
    description: 'We live here too',
    websiteUrl: 'https://www.spar.co.za',
    websiteLabel: 'spar.co.za',
    searchUrl: null,
    specialsUrl: 'https://www.spar.co.za/region-and-national-specials',
    cardProgram: 'sparRewards',
  },
];

export const storeById = (id: StoreId) => stores.find((s) => s.id === id)!;

/** Where to look up a product on the store's official website. */
export const productUrl = (store: Store, query: string) =>
  store.searchUrl ? store.searchUrl + encodeURIComponent(query.trim()) : store.specialsUrl;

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

/** A common grocery item. Prices come from the store's website, never from here. */
export type CatalogProduct = {
  name: string;
  size: string;
  category: string;
  emoji: string;
  popular: boolean;
};

const item = (name: string, size: string, category: string, emoji: string, popular = false) => ({
  name,
  size,
  category,
  emoji,
  popular,
});

export const catalog: CatalogProduct[] = [
  item('Full cream milk', '2 L', 'Dairy', '🥛', true),
  item('Large eggs', '18 pack', 'Dairy', '🥚', true),
  item('Cheddar cheese', '900 g', 'Dairy', '🧀'),
  item('Plain yoghurt', '1 kg', 'Dairy', '🥣'),
  item('Butter', '500 g', 'Dairy', '🧈'),
  item('White bread', '700 g', 'Bakery', '🍞', true),
  item('Brown bread', '700 g', 'Bakery', '🍞'),
  item('Bread rolls', '6 pack', 'Bakery', '🥯'),
  item('Bananas', 'per kg', 'Fruit & Veg', '🍌', true),
  item('Apples', '1.5 kg', 'Fruit & Veg', '🍎'),
  item('Potatoes', '2 kg', 'Fruit & Veg', '🥔'),
  item('Tomatoes', '1 kg', 'Fruit & Veg', '🍅'),
  item('Onions', '2 kg', 'Fruit & Veg', '🧅'),
  item('Chicken portions', '2 kg', 'Meat', '🍗', true),
  item('Beef mince', '500 g', 'Meat', '🥩'),
  item('Boerewors', '1 kg', 'Meat', '🌭'),
  item('Maize meal', '5 kg', 'Pantry', '🌽', true),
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
  shopriteXtraSavings: { label: 'Shoprite Xtra Savings', color: '#D20A0A', dark: '#880707' },
  sparRewards: { label: 'SPAR Rewards', color: '#00843D', dark: '#005628' },
  other: { label: 'Other card', color: '#37474F', dark: '#242E33' },
};

export type SavingsCard = { id: string; program: ProgramId; number: string; nickname: string };

export const cardTitle = (card: SavingsCard) => card.nickname || programs[card.program].label;
/** Card number grouped in fours for readability. */
export const formatCardNumber = (number: string) => number.replace(/(.{4})(?=.)/g, '$1 ');
export const maskCardNumber = (number: string) =>
  number.length <= 4 ? number : `•••• ${number.slice(-4)}`;
