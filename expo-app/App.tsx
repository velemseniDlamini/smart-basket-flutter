import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './src/components/ui.tsx';
import { AuthScreen } from './src/screens/AuthScreen.tsx';
import { BasketScreen } from './src/screens/BasketScreen.tsx';
import { CardsScreen } from './src/screens/CardsScreen.tsx';
import { HomeScreen } from './src/screens/HomeScreen.tsx';
import { InsightsScreen } from './src/screens/InsightsScreen.tsx';
import { LocationScreen } from './src/screens/LocationScreen.tsx';
import { ProductsScreen } from './src/screens/ProductsScreen.tsx';
import { ProfileScreen } from './src/screens/ProfileScreen.tsx';
import { ReceiptScreen } from './src/screens/ReceiptScreen.tsx';
import { ScannerScreen } from './src/screens/ScannerScreen.tsx';
import { WebScreen } from './src/screens/WebScreen.tsx';
import { LiveCatalogHost } from './src/services/liveCatalog.tsx';
import { AppProvider, useApp, type Page, type Tab } from './src/state.tsx';
import { colors } from './src/theme.ts';

const tabs: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'products', label: 'Products', icon: 'grid-view' },
  { id: 'basket', label: 'Basket', icon: 'shopping-basket' },
  { id: 'profile', label: 'Profile', icon: 'person' },
];

const screens: Record<Tab, () => React.ReactNode> = {
  home: HomeScreen,
  products: ProductsScreen,
  basket: BasketScreen,
  profile: ProfileScreen,
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Root />
      </AppProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const { ready, user, locationAsked } = useApp();
  if (!ready) return <ActivityIndicator style={{ flex: 1 }} size="large" color={colors.green} />;
  if (!user) return <AuthScreen />;
  if (!locationAsked) return <LocationScreen />;
  return <Shell />;
}

function PageView({ page }: { page: Page }) {
  switch (page.type) {
    case 'cards':
      return <CardsScreen />;
    case 'scanner':
      return <ScannerScreen />;
    case 'web':
      return <WebScreen url={page.url} title={page.title} />;
    case 'insights':
      return <InsightsScreen />;
    case 'receipt':
      return <ReceiptScreen receipt={page.receipt} fromHistory={page.fromHistory} />;
  }
}

function Shell() {
  const { tab, setTab, page, closePage, itemCount } = useApp();
  const insets = useSafeAreaInsets();
  const Screen = screens[tab];

  // Android's back button closes the open page, then returns to Home.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (page) closePage();
      else if (tab !== 'home') setTab('home');
      else return false;
      return true;
    });
    return () => subscription.remove();
  }, [page, tab, closePage, setTab]);

  const darkTop = page !== null || tab === 'basket';
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style={darkTop ? 'light' : 'dark'} />
      <LiveCatalogHost />
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Screen />
      </View>
      <View style={[styles.tabs, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {tabs.map(({ id, label, icon }) => {
          const selected = id === tab;
          const count = id === 'basket' ? itemCount : 0;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityLabel={count ? `${label}, ${count} in basket` : label}
              accessibilityState={{ selected }}
              onPress={() => setTab(id)}
              style={styles.tab}
            >
              <View style={[styles.tabIcon, selected && { backgroundColor: colors.greenLight }]}>
                <Icon name={icon} color={selected ? colors.greenDark : colors.muted} />
                {count > 0 && (
                  <View style={styles.badge}>
                    <Text allowFontScaling={false} style={styles.badgeText}>
                      {count}
                    </Text>
                  </View>
                )}
              </View>
              <Text
                allowFontScaling={false}
                style={{ fontSize: 12, fontWeight: selected ? '700' : '500', color: selected ? colors.ink : colors.muted }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {page && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
          <PageView page={page} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    paddingTop: 8,
    backgroundColor: colors.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  tab: { flex: 1, alignItems: 'center', gap: 3 },
  tabIcon: { width: 60, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -2,
    right: 8,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.red,
  },
  badgeText: { color: colors.white, fontSize: 11, fontWeight: '700' },
});
