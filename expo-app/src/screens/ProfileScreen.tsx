import type { ReactNode } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon, type IconName } from '../components/ui.tsx';
import { stores } from '../lib/data.ts';
import { supabase } from '../services/supabase.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

export function ProfileScreen() {
  const app = useApp();
  const insets = useSafeAreaInsets();

  const locationText = app.locating
    ? 'Detecting...'
    : {
        granted: app.location.label ?? 'Current location',
        denied: 'Permission not granted',
        off: 'Location services are off',
        unknown: 'Not set',
      }[app.location.status];

  const updateLocation = async () => {
    const { status } = await app.requestLocation();
    if (status !== 'denied') return;
    Alert.alert('Location is not allowed', 'You can allow it in Settings.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open Settings', onPress: () => Linking.openSettings() },
    ]);
  };

  const logOut = () =>
    Alert.alert('Log out?', 'You will need to sign in again to keep shopping.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        // Only this phone: the same account can stay signed in elsewhere.
        onPress: () => void supabase.auth.signOut({ scope: 'local' }),
      },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12 }}>
      <Text accessibilityRole="header" style={styles.title}>
        Profile
      </Text>
      <View style={styles.person}>
        <View style={styles.avatar}>
          <Text style={{ fontSize: 24, fontWeight: '800', color: colors.greenDark }}>
            {app.name[0]?.toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink }}>{app.name}</Text>
          <Text numberOfLines={1} style={{ marginTop: 2, color: colors.muted }}>
            {app.user?.email}
          </Text>
        </View>
      </View>

      <Group title="Shopping">
        <Row
          icon="location-on"
          title="Location"
          subtitle={locationText}
          action="refresh"
          onPress={() => !app.locating && updateLocation()}
        />
        <Row
          icon="wallet"
          title="Savings cards"
          subtitle={app.cards.length ? `${app.cards.length} saved` : 'Add your Xtra Savings or SPAR Rewards card'}
          onPress={() => app.setPage({ type: 'cards' })}
        />
        <Row
          icon="insights"
          title="Spending and receipts"
          subtitle="Trends, card savings and past slips"
          onPress={() => app.setPage({ type: 'insights' })}
        />
        <Row
          icon="storefront"
          title="Current store"
          subtitle={app.store?.name ?? 'None selected'}
          onPress={() => app.setTab('basket')}
        />
      </Group>
      <Group title="Official websites">
        {stores.map((store) => (
          <Row
            key={store.id}
            icon="language"
            title={store.websiteLabel}
            subtitle={`${store.name} official website`}
            action="open-in-new"
            onPress={() => app.setPage({ type: 'web', url: store.websiteUrl, title: store.name })}
          />
        ))}
      </Group>
      <Button
        variant="outlined"
        icon="logout"
        label="Log out"
        color={colors.red}
        onPress={logOut}
        style={{ marginTop: 24 }}
      />
    </ScrollView>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <Text style={styles.groupTitle}>{title.toUpperCase()}</Text>
      <View style={{ borderRadius: 18, overflow: 'hidden', backgroundColor: colors.white }}>{children}</View>
    </>
  );
}

function Row(props: {
  icon: IconName;
  title: string;
  subtitle: string;
  action?: IconName;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.field }]}
    >
      <Icon name={props.icon} color={colors.muted} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, color: colors.ink }}>{props.title}</Text>
        <Text style={{ marginTop: 2, fontSize: 13, color: colors.muted }}>{props.subtitle}</Text>
      </View>
      <Icon name={props.action ?? 'chevron-right'} size={22} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '800', color: colors.ink },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 18,
    padding: 18,
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.greenLight,
  },
  groupTitle: {
    marginTop: 24,
    marginBottom: 8,
    marginLeft: 4,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: colors.muted,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
});
