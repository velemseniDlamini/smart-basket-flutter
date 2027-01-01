import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@supabase/supabase-js';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  addToBasket,
  basketTotal,
  lineTotal,
  setQuantity,
  unitPrice,
  type BasketItem,
} from './lib/basket.ts';
import { acceptsCard, addShop, stores as builtIn, type SavingsCard, type Store } from './lib/data.ts';
import { addToList, type ListItem } from './lib/list.ts';
import { productKey, remember, type KnownProducts } from './lib/known.ts';
import type { Receipt } from './lib/receipt.ts';
import { locate, type LocationState } from './services/location.ts';
import { supabase } from './services/supabase.ts';

export type Tab = 'home' | 'list' | 'basket' | 'profile';
/** A full-screen page shown above the tabs. */
export type Page =
  | { type: 'cards' }
  | { type: 'scanner' }
  | { type: 'insights' }
  | { type: 'privacy' }
  | { type: 'receipt'; receipt: Receipt; fromHistory?: boolean };

/** What is kept on this phone for each account. */
type Saved = {
  storeId: string | null;
  basket: BasketItem[];
  cards: SavingsCard[];
  list: ListItem[];
  /** Products added before, by shop and barcode. */
  known: KnownProducts;
  /** Shops the shopper added. */
  shops: Store[];
  /** What they want to spend on a trip. */
  budget: number | null;
  /** What the till charged, by receipt id. */
  till: Record<string, number>;
};
const EMPTY: Saved = {
  storeId: null,
  basket: [],
  cards: [],
  list: [],
  known: {},
  shops: [],
  budget: null,
  till: {},
};
/** The history covers this many of the latest receipts. */
const MAX_RECEIPTS = 500;
const LOCATION_ASKED = 'location_prompt_done';
const savedKey = (userId: string) => `saved_${userId}`;

const NOT_SET_UP =
  'Deleting is not set up on the server yet. Run supabase/schema.sql in the Supabase SQL editor.';
/** Supabase's own message for a missing function or permission means little to a shopper. */
const setupHint = ({ code, message }: { code?: string; message: string }) =>
  code === 'PGRST202' || code === '42501' ? NOT_SET_UP : message;

function useAppValue() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [locationAsked, setLocationAsked] = useState<boolean | null>(null);
  const [location, setLocation] = useState<LocationState>({ status: 'unknown' });
  const [locating, setLocating] = useState(false);
  const [saved, setSaved] = useState<Saved>(EMPTY);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [category, setCategory] = useState<string | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [page, setPage] = useState<Page | null>(null);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setUser(data.session?.user ?? null))
      .catch(() => {})
      .finally(() => setAuthReady(true));
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      setUser(session?.user ?? null),
    );
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(LOCATION_ASKED)
      .then(async (asked) => {
        setLocationAsked(asked === 'true');
        if (asked === 'true') setLocation(await locate(false));
      })
      .catch(() => setLocationAsked(false));
  }, []);

  const userId = user?.id ?? null;
  useEffect(() => {
    let current = true;
    setLoadedFor(null);
    setSaved(EMPTY);
    setTab('home');
    setPage(null);
    if (userId) {
      AsyncStorage.getItem(savedKey(userId))
        .then((stored) => {
          if (current && stored) setSaved({ ...EMPTY, ...JSON.parse(stored) });
        })
        .catch(() => {})
        .finally(() => current && setLoadedFor(userId));
    }
    return () => {
      current = false;
    };
  }, [userId]);

  // Save only after this account's data was read, so it is never overwritten.
  useEffect(() => {
    if (!userId || loadedFor !== userId) return;
    AsyncStorage.setItem(savedKey(userId), JSON.stringify(saved)).catch(() => {});
  }, [saved, userId, loadedFor]);

  const requestLocation = useCallback(async () => {
    setLocating(true);
    const result = await locate(true);
    setLocation(result);
    setLocating(false);
    setLocationAsked(true);
    AsyncStorage.setItem(LOCATION_ASKED, 'true').catch(() => {});
    return result;
  }, []);

  const skipLocation = useCallback(() => {
    setLocationAsked(true);
    AsyncStorage.setItem(LOCATION_ASKED, 'true').catch(() => {});
  }, []);

  const stores = [...builtIn, ...saved.shops];
  const store = stores.find((option) => option.id === saved.storeId) ?? null;
  const hasCard = !!store && acceptsCard(store, saved.cards);
  const metadataName = user?.user_metadata?.full_name;
  const name =
    (typeof metadataName === 'string' && metadataName.trim()) ||
    user?.email?.split('@')[0] ||
    'Shopper';

  /** Closes the open page. A receipt opened from the history returns there. */
  const closePage = useCallback(
    () =>
      setPage((open) =>
        open?.type === 'receipt' && open.fromHistory ? { type: 'insights' } : null,
      ),
    [],
  );

  /** This shopper's latest receipts, newest first. */
  const loadReceipts = useCallback(async (): Promise<Receipt[]> => {
    const { data, error } = await supabase
      .from('shopping_receipts')
      .select('id, created_at, store_name, items, total')
      .order('created_at', { ascending: false })
      .limit(MAX_RECEIPTS);
    if (error) throw new Error(error.message);
    return data as Receipt[];
  }, []);

  const deleteReceipt = useCallback(async (id: string) => {
    const { data, error } = await supabase
      .from('shopping_receipts')
      .delete()
      .eq('id', id)
      .select('id');
    if (error) throw new Error(setupHint(error));
    if (!data.length) throw new Error(NOT_SET_UP);
    setSaved((s) => {
      const { [id]: _removed, ...till } = s.till;
      return { ...s, till };
    });
  }, []);

  /** Deletes the account with its receipts, and what this phone keeps for it. */
  const deleteAccount = async () => {
    if (!userId) return;
    const { error } = await supabase.rpc('delete_my_account');
    if (error) throw new Error(setupHint(error));
    // The account is gone, so the server may refuse this; the phone still signs out.
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    await AsyncStorage.removeItem(savedKey(userId));
  };

  return {
    user,
    name,
    ready: authReady && locationAsked !== null && (!userId || loadedFor === userId),
    locationAsked,
    location,
    locating,
    requestLocation,
    skipLocation,
    tab,
    setTab,
    category,
    setCategory,
    page,
    setPage,
    closePage,
    loadReceipts,
    deleteReceipt,
    deleteAccount,
    stores,
    addShop: (shopName: string, withCard: boolean) =>
      setSaved((s) => ({ ...s, shops: addShop(s.shops, shopName, withCard, `shop-${Date.now()}`) })),
    removeShop: (id: string) =>
      setSaved((s) => ({ ...s, shops: s.shops.filter((shop) => shop.id !== id) })),
    setShopCard: (id: string, withCard: boolean) =>
      setSaved((s) => ({
        ...s,
        shops: s.shops.map((shop) => (shop.id === id ? { ...shop, hasCard: withCard } : shop)),
      })),
    calculating,
    setCalculating,
    budget: saved.budget,
    setBudget: (budget: number | null) => setSaved((s) => ({ ...s, budget })),
    till: saved.till,
    setTill: (receiptId: string, amount: number | null) =>
      setSaved((s) => {
        const { [receiptId]: _old, ...till } = s.till;
        return { ...s, till: amount === null ? till : { ...till, [receiptId]: amount } };
      }),
    store,
    basket: saved.basket,
    /** The shopper has saved the card that this store accepts. */
    hasCard,
    /** What this shopper pays: card prices count only if they have the card. */
    total: basketTotal(saved.basket, hasCard),
    totalWithCard: basketTotal(saved.basket, true),
    totalWithoutCard: basketTotal(saved.basket, false),
    itemCount: saved.basket.reduce((sum, item) => sum + item.quantity, 0),
    cards: saved.cards,
    selectStore: (next: Store) =>
      setSaved((s) => ({ ...s, storeId: next.id, basket: s.storeId === next.id ? s.basket : [] })),
    leaveStore: () => setSaved((s) => ({ ...s, storeId: null, basket: [] })),
    addProduct: (productName: string, price: number, cardPrice: number | null) =>
      setSaved((s) => ({ ...s, basket: addToBasket(s.basket, productName, price, cardPrice) })),
    changeQuantity: (index: number, quantity: number) =>
      setSaved((s) => ({ ...s, basket: setQuantity(s.basket, index, quantity) })),
    /** A product added before with this barcode at this store. */
    knownProduct: (barcode: string) =>
      store ? (saved.known[productKey(store.id, barcode)] ?? null) : null,
    rememberProduct: (barcode: string, name: string, price: number, cardPrice: number | null) =>
      setSaved((s) =>
        s.storeId
          ? {
              ...s,
              known: remember(s.known, productKey(s.storeId, barcode), {
                name,
                price,
                cardPrice,
                seen: new Date().toISOString(),
              }),
            }
          : s,
      ),
    list: saved.list,
    addToList: (itemName: string) => setSaved((s) => ({ ...s, list: addToList(s.list, itemName) })),
    toggleListItem: (itemName: string) =>
      setSaved((s) => ({
        ...s,
        list: s.list.map((item) => (item.name === itemName ? { ...item, done: !item.done } : item)),
      })),
    removeListItem: (itemName: string) =>
      setSaved((s) => ({ ...s, list: s.list.filter((item) => item.name !== itemName) })),
    clearDone: () => setSaved((s) => ({ ...s, list: s.list.filter((item) => !item.done) })),
    clearBasket: () => setSaved((s) => ({ ...s, basket: [] })),
    addCard: (card: Omit<SavingsCard, 'id'>) =>
      setSaved((s) => ({ ...s, cards: [...s.cards, { ...card, id: `${Date.now()}` }] })),
    removeCard: (id: string) =>
      setSaved((s) => ({ ...s, cards: s.cards.filter((card) => card.id !== id) })),
    /** Saves the basket as a receipt in Supabase, then empties it. */
    checkout: async (): Promise<Receipt> => {
      if (!user) throw new Error('Sign in before generating a receipt.');
      if (!store || !saved.basket.length) throw new Error('Your basket is empty.');
      const draft = {
        store_name: store.name,
        items: saved.basket.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unit_price: unitPrice(item, hasCard),
          line_total: lineTotal(item, hasCard),
          // Kept so the slip and the history can show what the card saved.
          ...(item.cardPrice != null && { normal_price: item.price, card_price: item.cardPrice }),
        })),
        total: basketTotal(saved.basket, hasCard),
      };
      const { data, error } = await supabase
        .from('shopping_receipts')
        .insert({ ...draft, user_id: user.id })
        .select('id, created_at')
        .single();
      if (error) throw new Error(error.message);
      setSaved((s) => ({ ...s, basket: [] }));
      return { ...draft, id: data.id, created_at: data.created_at };
    },
  };
}

type App = ReturnType<typeof useAppValue>;
const AppContext = createContext<App | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  return <AppContext value={useAppValue()}>{children}</AppContext>;
}

export function useApp(): App {
  const app = use(AppContext);
  if (!app) throw new Error('useApp must be used inside AppProvider');
  return app;
}
