import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { categories, productUrl, storeById, type CatalogProduct, type Store } from '../lib/data.ts';
import type { LiveProduct } from '../lib/liveProducts.ts';
import { useLiveProduct } from '../services/liveCatalog.tsx';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';
import { Button, Icon } from './ui.tsx';

function Photo({ url, emoji, loading }: { url?: string; emoji: string; loading?: boolean }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  if (url && url !== failedUrl) {
    return (
      <Image
        source={{ uri: url }}
        resizeMode="contain"
        style={styles.photo}
        onError={() => setFailedUrl(url)}
      />
    );
  }
  return loading ? <ActivityIndicator color={colors.green} /> : <Text style={{ fontSize: 46 }}>{emoji}</Text>;
}

function LivePrice({ product }: { product: LiveProduct }) {
  const promotion = product.wasPrice || product.badge;
  return (
    <View style={{ flex: 1 }}>
      {product.priceLabel && (
        <Text numberOfLines={1} style={styles.small}>
          {product.priceLabel}
        </Text>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 6 }}>
        <Text style={[styles.price, !!promotion && { color: colors.red }]}>{product.price}</Text>
        {product.wasPrice && (
          <Text style={[styles.small, { textDecorationLine: 'line-through' }]}>{product.wasPrice}</Text>
        )}
      </View>
    </View>
  );
}

/** Catalogue item that opens the product on the store's official website. */
export function ProductCard({ product, store }: { product: CatalogProduct; store: Store }) {
  const { setPage } = useApp();
  const { product: live, loading } = useLiveProduct(store, product.name);
  const tint = categories.find((c) => c.name === product.category)?.tint;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${live?.name ?? product.name}${live ? `, ${live.price}` : ''}`}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.85 : 1 }]}
      onPress={() => setPage({ type: 'web', url: productUrl(store, product.name), title: product.name })}
    >
      <View style={[styles.photoBox, { backgroundColor: live?.imageUrl ? colors.white : tint }]}>
        <Photo url={live?.imageUrl} emoji={product.emoji} loading={loading} />
      </View>
      <Text numberOfLines={live ? 2 : 1} style={styles.name}>
        {live?.name ?? product.name}
      </Text>
      {!live && (
        <Text numberOfLines={1} style={styles.small}>
          {product.size} · {product.category}
        </Text>
      )}
      <View style={styles.footer}>
        {live ? (
          <LivePrice product={live} />
        ) : (
          <Text style={styles.link}>
            {loading ? 'Loading price...' : store.searchUrl ? 'See price' : 'See specials'}
          </Text>
        )}
        <View style={styles.open}>
          <Icon name="open-in-new" size={16} color={colors.white} />
        </View>
      </View>
    </Pressable>
  );
}

/** A SPAR special with its photo and price from spar.co.za. */
export function SparCard({ special }: { special: LiveProduct }) {
  const { setPage } = useApp();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${special.name}, ${special.priceLabel ?? ''} ${special.price}`}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.85 : 1 }]}
      onPress={() =>
        setPage({ type: 'web', url: storeById('spar').specialsUrl, title: 'SPAR specials' })
      }
    >
      <View style={styles.photoBox}>
        <Photo url={special.imageUrl} emoji="🏷️" />
        {special.badge && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{special.badge}</Text>
          </View>
        )}
      </View>
      <Text numberOfLines={2} style={styles.name}>
        {special.name}
      </Text>
      {special.size && (
        <Text numberOfLines={1} style={styles.small}>
          {special.size}
        </Text>
      )}
      <View style={styles.footer}>
        <LivePrice product={special} />
      </View>
    </Pressable>
  );
}

/** Shown while SPAR's specials load, or when they can't be read. */
export function SparUnavailable({ loading, retry }: { loading: boolean; retry: () => void }) {
  const { setPage } = useApp();
  if (loading) return <ActivityIndicator color={colors.green} style={{ margin: 60 }} />;
  return (
    <View style={{ alignItems: 'center', padding: 24 }}>
      <Text style={{ color: colors.muted, textAlign: 'center' }}>
        SPAR specials are unavailable right now
      </Text>
      <Button variant="text" label="Try again" onPress={retry} />
      <Button
        variant="text"
        label="Open spar.co.za"
        onPress={() =>
          setPage({ type: 'web', url: storeById('spar').specialsUrl, title: 'SPAR specials' })
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, height: 246, padding: 12, borderRadius: 18, backgroundColor: colors.white },
  photoBox: {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: { width: '100%', height: '100%' },
  name: { marginTop: 8, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  small: { fontSize: 12, color: colors.muted },
  footer: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  link: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.green },
  price: { fontSize: 16, fontWeight: '800', color: colors.ink },
  open: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.green,
  },
  badge: {
    position: 'absolute',
    left: 0,
    top: 0,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: '#D71920',
  },
  badgeText: { color: colors.white, fontSize: 11, fontWeight: '700' },
});
