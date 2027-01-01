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
  type BasketItem,
} from './lib/basket.ts';
import { storeById, type SavingsCard, type Store, type StoreId } from './lib/data.ts';
import type { Receipt } from './lib/receipt.ts';
import { locate, type LocationState } from './services/location.ts';
import { supabase } from './services/supabase.ts';

export type Tab = 'home' | 'products' | 'basket' | 'profile';
/** A full-screen page shown above the tabs. */
export type Page =
  | { type: 'cards' }
  | { type: 'scanner' }
  | { type: 'web'; url: string; title: string }
  | { type: 'receipt'; receipt: Receipt };

/** What is kept on this phone for each account. */
type Saved = { storeId: StoreId | null; basket: BasketItem[]; cards: SavingsCard[] };
const EMPTY: Saved = { storeId: null, basket: [], cards: [] };
const LOCATION_ASKED = 'location_prompt_done';
const savedKey = (userId: string) => `saved_${userId}`;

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

  const store: Store | null = saved.storeId ? storeById(saved.storeId) ?? null : null;
  const metadataName = user?.user_metadata?.full_name;
  const name =
    (typeof metadataName === 'string' && metadataName.trim()) ||
    user?.email?.split('@')[0] ||
    'Shopper';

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
    store,
    basket: saved.basket,
    total: basketTotal(saved.basket),
    itemCount: saved.basket.reduce((sum, item) => sum + item.quantity, 0),
    cards: saved.cards,
    selectStore: (next: Store) =>
      setSaved((s) => ({ ...s, storeId: next.id, basket: s.storeId === next.id ? s.basket : [] })),
    leaveStore: () => setSaved((s) => ({ ...s, storeId: null, basket: [] })),
    addProduct: (productName: string, price: number) =>
      setSaved((s) => ({ ...s, basket: addToBasket(s.basket, productName, price) })),
    changeQuantity: (index: number, quantity: number) =>
      setSaved((s) => ({ ...s, basket: setQuantity(s.basket, index, quantity) })),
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
          unit_price: item.price,
          line_total: lineTotal(item),
        })),
        total: basketTotal(saved.basket),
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
