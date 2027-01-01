import { useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProductCard, SparCard, SparUnavailable } from '../components/products.tsx';
import { StoreLogo } from '../components/StoreLogo.tsx';
import { Icon, IconButton } from '../components/ui.tsx';
import { catalog, categories, productUrl, storeById, stores, type CatalogProduct, type StoreId } from '../lib/data.ts';
import type { LiveProduct } from '../lib/liveProducts.ts';
import { useSparSpecials } from '../services/liveCatalog.tsx';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

type Row = { key: string; product?: CatalogProduct; special?: LiveProduct };

export function ProductsScreen() {
  const app = useApp();
  const insets = useSafeAreaInsets();
  const [chosen, setChosen] = useState<StoreId | null>(null);
  const [query, setQuery] = useState('');
  const store = storeById(chosen ?? app.store?.id ?? 'shoprite');
  const isSpar = store.id === 'spar';
  const spar = useSparSpecials(isSpar);
  const term = query.trim();
  const matches = (name: string) => name.toLowerCase().includes(term.toLowerCase());

  const rows: Row[] = isSpar
    ? (spar.specials ?? [])
        .map((special, index) => ({ key: `spar-${index}`, special }))
        .filter((row) => matches(row.special.name))
    : catalog
        .filter((p) => (!app.category || p.category === app.category) && matches(p.name))
        .map((product) => ({ key: product.name, product }));

  const searchSite = () => {
    if (term && store.searchUrl) {
      app.setPage({ type: 'web', url: productUrl(store, term), title: `Search: ${term}` });
    }
  };

  const header = (
    <View style={{ gap: 14, paddingBottom: 14 }}>
      <Text accessibilityRole="header" style={styles.title}>
        Products
      </Text>
      <View style={styles.segments}>
        {stores.map((option) => (
          <Pressable
            key={option.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: option.id === store.id }}
            onPress={() => setChosen(option.id)}
            style={[styles.segment, option.id === store.id && { backgroundColor: colors.greenLight }]}
          >
            <Text style={{ fontWeight: '700', color: colors.ink }}>{option.name}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.search}>
        <Icon name="search" color={colors.muted} />
        <TextInput
          accessibilityLabel="Search products"
          placeholder="Search products"
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={searchSite}
          returnKeyType="search"
          style={{ flex: 1, minHeight: 50, paddingHorizontal: 12, fontSize: 16, color: colors.ink }}
        />
        {!!query && (
          <IconButton icon="close" label="Clear search" color={colors.muted} onPress={() => setQuery('')} />
        )}
      </View>
      <Pressable
        accessibilityRole="link"
        onPress={() =>
          app.setPage({
            type: 'web',
            url: store.searchUrl ? store.websiteUrl : store.specialsUrl,
            title: store.searchUrl ? store.name : `${store.name} specials`,
          })
        }
        style={styles.site}
      >
        <StoreLogo id={store.id} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '800', color: colors.ink }}>
            {store.searchUrl ? `Official ${store.name} website` : `${store.name} specials`}
          </Text>
          <Text style={{ marginTop: 2, fontSize: 12, color: colors.muted }}>
            {store.searchUrl
              ? `Live prices and the full catalogue on ${store.websiteLabel}`
              : "SPAR sells online through the SPAR2U app. See this week's official specials."}
          </Text>
        </View>
        <Icon name="open-in-new" size={20} color={colors.muted} />
      </Pressable>
      {isSpar ? (
        spar.specials && (
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink }}>
            This week's SPAR specials ({rows.length})
          </Text>
        )
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -20 }}
          contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
        >
          {[null, ...categories.map((c) => c.name)].map((name) => {
            const selected = app.category === name;
            return (
              <Pressable
                key={name ?? 'All'}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => app.setCategory(name)}
                style={[styles.chip, selected && { backgroundColor: colors.green }]}
              >
                <Text style={{ fontWeight: '600', color: selected ? colors.white : colors.ink }}>
                  {name ?? 'All'}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {!!term && !!store.searchUrl && (
        <Pressable accessibilityRole="link" onPress={searchSite} style={styles.site}>
          <Icon name="travel-explore" color={colors.green} />
          <Text style={{ flex: 1, color: colors.ink }}>
            Search {store.websiteLabel} for "{term}"
          </Text>
          <Icon name="open-in-new" size={18} color={colors.muted} />
        </Pressable>
      )}
    </View>
  );

  return (
    <FlatList
      data={rows}
      numColumns={2}
      keyExtractor={(row) => row.key}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={header}
      ListEmptyComponent={
        isSpar && !spar.specials ? (
          <SparUnavailable loading={spar.loading} retry={spar.retry} />
        ) : (
          <Text style={{ padding: 32, textAlign: 'center', color: colors.muted }}>No matching products</Text>
        )
      }
      contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 24 }}
      columnWrapperStyle={{ gap: 14, marginBottom: 14 }}
      renderItem={({ item, index }) => (
        <>
          {item.special ? (
            <SparCard special={item.special} />
          ) : (
            <ProductCard product={item.product!} store={store} />
          )}
          {/* Keeps a lone last card at half width. */}
          {index === rows.length - 1 && index % 2 === 0 && <View style={{ flex: 1 }} />}
        </>
      )}
    />
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '800', color: colors.ink },
  segments: { flexDirection: 'row', padding: 4, borderRadius: 16, backgroundColor: colors.white },
  segment: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 4,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  site: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
});
