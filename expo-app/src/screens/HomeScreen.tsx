import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProductCard, SparCard, SparUnavailable } from '../components/products.tsx';
import { AddCardSheet, CardFace } from '../components/savings.tsx';
import { StoreLogo } from '../components/StoreLogo.tsx';
import { Button, Icon, SectionTitle } from '../components/ui.tsx';
import { catalog, categories, stores } from '../lib/data.ts';
import { useSparSpecials } from '../services/liveCatalog.tsx';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

const popular = catalog.filter((product) => product.popular);

export function HomeScreen() {
  const app = useApp();
  const insets = useSafeAreaInsets();
  const [adding, setAdding] = useState(false);
  const store = app.store ?? stores[0];
  const isSpar = store.id === 'spar';
  const spar = useSparSpecials(isSpar);
  const firstName = app.name.split(' ')[0];

  const showProducts = (category: string | null) => {
    app.setCategory(category);
    app.setTab('products');
  };

  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 24 }}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Update location"
          disabled={app.locating}
          onPress={app.requestLocation}
          style={styles.location}
        >
          <Icon name="location-on" size={26} color={colors.green} />
          <View style={{ flexShrink: 1 }}>
            <Text style={{ fontSize: 12, color: colors.muted }}>Shopping near</Text>
            <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '800', color: colors.ink }}>
              {app.locating
                ? 'Detecting...'
                : app.location.status === 'granted'
                  ? (app.location.label ?? 'Current location')
                  : 'Set your location'}
            </Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Profile"
          onPress={() => app.setTab('profile')}
          style={styles.avatar}
        >
          <Text style={{ fontWeight: '800', color: colors.greenDark }}>{firstName[0]?.toUpperCase()}</Text>
        </Pressable>
      </View>

      <Text style={styles.greeting}>
        Hi {firstName},{'\n'}
        <Text style={{ fontWeight: '800' }}>what are we buying today?</Text>
      </Text>

      <Pressable accessibilityRole="button" onPress={() => showProducts(null)} style={styles.search}>
        <Icon name="search" color={colors.muted} />
        <Text style={{ fontSize: 15, color: colors.muted }}>Search milk, bread, rice...</Text>
      </Pressable>

      <LinearGradient
        colors={[colors.green, '#43A047']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.banner}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerTitle}>Know your total{'\n'}before the till</Text>
          <Text style={{ marginTop: 6, color: colors.greenPale, fontSize: 13 }}>
            Scan shelf labels as you shop.
          </Text>
          <Button
            label="Start scanning"
            color={colors.amber}
            textColor={colors.ink}
            onPress={() => {
              app.setTab('basket');
              if (app.store) app.setPage({ type: 'scanner' });
            }}
            style={{ alignSelf: 'flex-start', minHeight: 44, marginTop: 14 }}
          />
        </View>
        <View style={styles.bannerIcon}>
          <Icon name="qr-code-scanner" size={50} color={colors.white} />
        </View>
      </LinearGradient>

      <Pressable
        accessibilityRole="button"
        onPress={() => app.setPage({ type: 'insights' })}
        style={styles.insights}
      >
        <Icon name="insights" color={colors.green} size={28} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: colors.ink }}>Your spending</Text>
          <Text style={{ marginTop: 2, fontSize: 13, color: colors.muted }}>
            See trends, usual buys and card savings
          </Text>
        </View>
        <Icon name="chevron-right" color={colors.muted} />
      </Pressable>

      <SectionTitle
        title="Savings cards"
        action={app.cards.length ? 'Manage' : undefined}
        onAction={() => app.setPage({ type: 'cards' })}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {app.cards.map((card) => (
          <CardFace key={card.id} card={card} compact />
        ))}
        <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={styles.addCard}>
          <Icon name="add-card" color={colors.green} size={28} />
          <Text style={{ marginTop: 8, fontWeight: '700', color: colors.ink }}>Add a card</Text>
          <Text style={{ fontSize: 11, color: colors.muted }}>Xtra Savings, Rewards</Text>
        </Pressable>
      </ScrollView>

      <SectionTitle title="Choose a store" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {stores.map((option) => (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityLabel={`Shop at ${option.name}`}
            onPress={() => {
              // Switching with a full basket is confirmed on the Basket tab.
              if (!app.basket.length) app.selectStore(option);
              app.setTab('basket');
            }}
            style={styles.store}
          >
            <StoreLogo id={option.id} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: colors.ink }}>{option.name}</Text>
              <Text style={{ marginVertical: 5, fontSize: 12, color: colors.muted }}>
                {option.description}
              </Text>
              <Text style={{ fontSize: 12, fontWeight: '800', color: colors.green }}>Shop now</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>

      <SectionTitle title="Categories" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {categories.map((category) => (
          <Pressable
            key={category.name}
            accessibilityRole="button"
            onPress={() => showProducts(category.name)}
            style={{ width: 74, alignItems: 'center' }}
          >
            <View style={[styles.category, { backgroundColor: category.tint }]}>
              <Text style={{ fontSize: 28 }}>{category.emoji}</Text>
            </View>
            <Text numberOfLines={1} style={{ marginTop: 6, fontSize: 12, fontWeight: '600', color: colors.ink }}>
              {category.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <SectionTitle
        title={isSpar ? 'Specials at SPAR' : `Popular at ${store.name}`}
        action="See all"
        onAction={() => showProducts(null)}
      />
      {isSpar && !spar.specials ? (
        <SparUnavailable loading={spar.loading} retry={spar.retry} />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {isSpar
            ? spar.specials?.slice(0, 20).map((special, index) => (
                <View key={index} style={{ width: 160 }}>
                  <SparCard special={special} />
                </View>
              ))
            : popular.map((product) => (
                <View key={product.name} style={{ width: 160 }}>
                  <ProductCard product={product} store={store} />
                </View>
              ))}
        </ScrollView>
      )}
      <AddCardSheet visible={adding} onClose={() => setAdding(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 12 },
  location: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.greenLight,
  },
  greeting: { marginTop: 20, paddingHorizontal: 20, fontSize: 26, lineHeight: 33, color: colors.ink },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    marginTop: 18,
    marginHorizontal: 20,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    marginHorizontal: 20,
    padding: 20,
    borderRadius: 22,
  },
  bannerTitle: { color: colors.white, fontSize: 20, lineHeight: 25, fontWeight: '800' },
  bannerIcon: {
    width: 90,
    height: 90,
    borderRadius: 45,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  insights: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 14,
    marginHorizontal: 20,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  row: { paddingHorizontal: 20, gap: 14 },
  addCard: {
    width: 150,
    height: 120,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  store: {
    width: 220,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  category: { width: 62, height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
