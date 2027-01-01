import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { productUrl, storeById, type Store } from '../lib/data.ts';
import {
  pollingScript,
  shopriteScript,
  sparScript,
  toLiveProduct,
  type LiveProduct,
} from '../lib/liveProducts.ts';

/*
 * Reads product photos and prices from the stores' official websites by loading
 * their pages in a hidden WebView, one at a time. Results are cached for a few
 * hours, and a page that failed is tried again after a few minutes.
 */
const CACHE_KEY = 'live_catalog_v1';
const FRESH_MS = 6 * 60 * 60_000;
const RETRY_MS = 5 * 60_000;
const PAGE_TIMEOUT_MS = 40_000;
const SPAR_KEY = 'spar';
const SPAR_URL = 'https://www.spar.co.za/national-specials';

type Entry = { products: LiveProduct[]; fetchedAt: number };
type Snapshot = { entries: Record<string, Entry>; queue: string[]; failedAt: Record<string, number> };

const supported = Platform.OS !== 'web';
let snapshot: Snapshot = { entries: {}, queue: [], failedAt: {} };
const listeners = new Set<() => void>();

function update(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const useSnapshot = () => useSyncExternalStore(subscribe, () => snapshot, () => snapshot);

const cacheLoaded = AsyncStorage.getItem(CACHE_KEY)
  .then((stored) => {
    if (stored) update({ entries: JSON.parse(stored) });
  })
  .catch(() => {});

async function request(key: string) {
  await cacheLoaded;
  const now = Date.now();
  const { entries, queue, failedAt } = snapshot;
  if (
    queue.includes(key) ||
    now - (entries[key]?.fetchedAt ?? 0) < FRESH_MS ||
    now - (failedAt[key] ?? 0) < RETRY_MS
  ) {
    return;
  }
  // SPAR's single page feeds many cards, so it goes next.
  const [current, ...waiting] = queue;
  if (key === SPAR_KEY && current) update({ queue: [current, key, ...waiting] });
  else update({ queue: [...queue, key] });
}

function finish(key: string, data: unknown) {
  if (snapshot.queue[0] !== key) return;
  const queue = snapshot.queue.slice(1);
  const products = (Array.isArray(data) ? data : [data])
    .map(toLiveProduct)
    .filter((product) => product !== null);
  if (!products.length) {
    update({ queue, failedAt: { ...snapshot.failedAt, [key]: Date.now() } });
    return;
  }
  const entries = { ...snapshot.entries, [key]: { products, fetchedAt: Date.now() } };
  update({ queue, entries });
  AsyncStorage.setItem(CACHE_KEY, JSON.stringify(entries)).catch(() => {});
}

function useEntry(key: string, enabled: boolean) {
  const { entries, queue } = useSnapshot();
  useEffect(() => {
    if (enabled && supported) request(key);
  }, [key, enabled]);
  return { products: entries[key]?.products, loading: queue.includes(key) };
}

/** Live listing for a catalogue item at Shoprite, which has product search. */
export function useLiveProduct(store: Store, term: string) {
  const { products, loading } = useEntry(`shoprite:${term}`, store.id === 'shoprite');
  return store.id === 'shoprite' ? { product: products?.[0], loading } : { loading: false };
}

/** SPAR has no product search, so its current national specials are shown instead. */
export function useSparSpecials(enabled: boolean) {
  const { products, loading } = useEntry(SPAR_KEY, enabled);
  return { specials: products, loading, retry: () => {
    update({ failedAt: { ...snapshot.failedAt, [SPAR_KEY]: 0 } });
    request(SPAR_KEY);
  } };
}

/** The hidden browser. It needs a real size for the pages to lay out. */
export function LiveCatalogHost() {
  const key = useSnapshot().queue[0];
  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(() => finish(key, null), PAGE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [key]);

  if (!key || !supported) return null;
  const isSpar = key === SPAR_KEY;
  const uri = isSpar ? SPAR_URL : productUrl(storeById('shoprite'), key.slice('shoprite:'.length));
  return (
    <View style={styles.host} pointerEvents="none" accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <WebView
        key={key}
        source={{ uri }}
        injectedJavaScript={pollingScript(key, isSpar ? sparScript : shopriteScript)}
        onMessage={(event) => {
          try {
            const message = JSON.parse(event.nativeEvent.data);
            if (message.key === key) finish(key, message.data);
          } catch {
            // The store's own pages can post unrelated messages.
          }
        }}
        onError={() => finish(key, null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, top: 0, width: 400, height: 900, opacity: 0.01 },
});
