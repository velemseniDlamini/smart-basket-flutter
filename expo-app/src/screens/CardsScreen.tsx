import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddCardSheet, CardFace } from '../components/savings.tsx';
import { Button, Header, Icon } from '../components/ui.tsx';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

export function CardsScreen() {
  const { cards, setPage } = useApp();
  const insets = useSafeAreaInsets();
  const [adding, setAdding] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <Header title="Savings cards" onBack={() => setPage(null)} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 20, gap: 16 }}>
        {cards.map((card) => (
          <CardFace key={card.id} card={card} />
        ))}
        {!cards.length && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <Icon name="wallet" size={72} color="#A5D6A7" />
            <Text style={{ marginTop: 16, fontSize: 20, fontWeight: '800', color: colors.ink }}>
              No savings cards yet
            </Text>
            <Text style={{ marginTop: 8, lineHeight: 20, textAlign: 'center', color: colors.muted }}>
              Add your Xtra Savings or SPAR Rewards card and show its barcode at the till.
            </Text>
          </View>
        )}
      </ScrollView>
      <Button
        icon="add-card"
        label="Add card"
        onPress={() => setAdding(true)}
        style={{ marginHorizontal: 20, marginTop: 8, marginBottom: insets.bottom + 12 }}
      />
      <AddCardSheet visible={adding} onClose={() => setAdding(false)} />
    </View>
  );
}
