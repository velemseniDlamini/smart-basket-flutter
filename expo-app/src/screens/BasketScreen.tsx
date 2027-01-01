import { useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BudgetBar } from '../components/budget.tsx';
import { CalculatorButton } from '../components/Calculator.tsx';
import { AddShopSheet } from '../components/shops.tsx';
import { Button, Header, Icon, IconButton } from '../components/ui.tsx';
import { formatZar, lineTotal, unitPrice } from '../lib/basket.ts';
import { storeCardName, type Store } from '../lib/data.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

const itemsLabel = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`;

export function BasketScreen() {
  return useApp().store ? <Shopping /> : <ChooseStore />;
}

function ChooseStore() {
  const { name, stores, selectStore, removeShop } = useApp();
  const [adding, setAdding] = useState(false);

  const confirmRemove = (store: Store) =>
    Alert.alert(`Remove ${store.name}?`, 'Receipts from this shop are kept.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => removeShop(store.id) },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <Header title="Choose a store" />
      <ScrollView contentContainerStyle={{ padding: 24, gap: 12 }}>
        <Text style={{ fontSize: 24, fontWeight: '800', color: colors.ink }}>Hello, {name}!</Text>
        <Text style={{ marginBottom: 8, fontSize: 16, color: colors.muted }}>
          Where are you shopping today?
        </Text>
        {stores.map((store) => (
          <View key={store.id} style={styles.storeCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={store.name}
              onPress={() => selectStore(store)}
              style={styles.storeButton}
            >
              <Icon name="storefront" size={34} color={colors.green} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>{store.name}</Text>
                <Text style={{ marginTop: 2, fontSize: 13, color: colors.muted }}>
                  {store.cardProgram ? storeCardName(store) : 'Your shop'}
                </Text>
              </View>
            </Pressable>
            {!store.cardProgram && (
              <IconButton
                icon="delete-outline"
                label={`Remove ${store.name}`}
                color={colors.muted}
                onPress={() => confirmRemove(store)}
              />
            )}
          </View>
        ))}
        <Button variant="outlined" icon="add-business" label="Add a shop" onPress={() => setAdding(true)} />
      </ScrollView>
      <AddShopSheet visible={adding} onClose={() => setAdding(false)} />
    </View>
  );
}

function Shopping() {
  const app = useApp();
  const [saving, setSaving] = useState(false);
  const store = app.store!;
  const cardName = storeCardName(store);
  const cardSaving = app.totalWithoutCard - app.totalWithCard;

  const leave = () => {
    if (!app.basket.length) {
      app.leaveStore();
      return;
    }
    Alert.alert(
      'Leave this store?',
      `Your basket has ${itemsLabel(app.itemCount)}. Changing store will empty it.`,
      [
        { text: 'Keep shopping', style: 'cancel' },
        { text: 'Empty basket', style: 'destructive', onPress: app.leaveStore },
      ],
    );
  };

  const save = async () => {
    setSaving(true);
    try {
      app.setPage({ type: 'receipt', receipt: await app.checkout() });
    } catch (error) {
      Alert.alert(
        'Could not generate receipt',
        `${error instanceof Error ? error.message : 'Please try again.'}\n\nYour basket is unchanged.`,
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmSave = () =>
    Alert.alert(
      'Generate receipt',
      `Generate a receipt for ${itemsLabel(app.itemCount)} totalling ${formatZar(app.total)}? This empties your basket.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Generate', onPress: save },
      ],
    );

  const confirmClear = () =>
    Alert.alert('Clear basket?', 'This removes every item.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: app.clearBasket },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <Header
        title={store.name}
        onBack={leave}
        backLabel="Change store"
        right={
          <>
            <CalculatorButton color={colors.white} />
            {app.basket.length > 0 && (
              <IconButton icon="delete-sweep" label="Clear basket" color={colors.white} onPress={confirmClear} />
            )}
          </>
        }
      />
      <FlatList
        data={app.basket}
        keyExtractor={(item) => `${item.name.toLowerCase()}|${item.price}`}
        contentContainerStyle={{ flexGrow: 1, padding: 20 }}
        ListEmptyComponent={
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <Icon name="photo-camera" size={76} color="#BDBDBD" />
            <Text style={{ marginTop: 20, fontSize: 22, fontWeight: '800', color: colors.ink }}>
              Ready to scan
            </Text>
            <Text style={{ marginTop: 10, fontSize: 15, lineHeight: 22, textAlign: 'center', color: colors.muted }}>
              Point the camera at a shelf label, check the name and price, then add it to your basket.
            </Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <View style={styles.item}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>{item.name}</Text>
              <Text style={{ marginTop: 3, fontSize: 13, color: colors.muted }}>
                {formatZar(unitPrice(item, app.hasCard))} each
              </Text>
              {item.cardPrice != null && (
                <Text style={{ marginTop: 2, fontSize: 12, color: colors.muted }}>
                  {app.hasCard
                    ? `${formatZar(item.price)} without card`
                    : `${formatZar(item.cardPrice)} with card`}
                </Text>
              )}
            </View>
            <IconButton
              icon={item.quantity === 1 ? 'delete-outline' : 'remove-circle-outline'}
              label={item.quantity === 1 ? `Remove ${item.name}` : `One less ${item.name}`}
              size={22}
              onPress={() => app.changeQuantity(index, item.quantity - 1)}
            />
            <Text style={{ minWidth: 20, textAlign: 'center', fontSize: 16, color: colors.ink }}>
              {item.quantity}
            </Text>
            <IconButton
              icon="add-circle-outline"
              label={`One more ${item.name}`}
              size={22}
              onPress={() => app.changeQuantity(index, item.quantity + 1)}
            />
            <Text style={styles.itemTotal}>{formatZar(lineTotal(item, app.hasCard))}</Text>
          </View>
        )}
      />
      <View style={styles.footer}>
        <BudgetBar />
        {cardSaving > 0 && (
          <View style={styles.cardBox}>
            <PriceRow label={`With ${cardName}`} amount={app.totalWithCard} selected={app.hasCard} />
            <PriceRow label="Without a card" amount={app.totalWithoutCard} selected={!app.hasCard} />
            {app.hasCard ? (
              <Text style={styles.cardNote}>
                Your card saves you {formatZar(cardSaving)}
              </Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() =>
                  store.cardProgram ? app.setPage({ type: 'cards' }) : app.setShopCard(store.id, true)
                }
              >
                <Text style={[styles.cardNote, { textDecorationLine: 'underline' }]}>
                  {store.cardProgram
                    ? `Add your card to save ${formatZar(cardSaving)}`
                    : `I have this shop's card (saves ${formatZar(cardSaving)})`}
                </Text>
              </Pressable>
            )}
          </View>
        )}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={{ fontSize: 15, color: colors.muted }}>{itemsLabel(app.itemCount)}</Text>
          <Text accessibilityLabel={`Total ${formatZar(app.total)}`} style={styles.total}>
            {formatZar(app.total)}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {app.basket.length > 0 && (
            <Button
              variant="outlined"
              label="Receipt"
              icon="receipt-long"
              busy={saving}
              onPress={confirmSave}
              style={{ flex: 1 }}
            />
          )}
          <Button
            label="Scan"
            icon="photo-camera"
            disabled={saving}
            onPress={() => app.setPage({ type: 'scanner' })}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </View>
  );
}

function PriceRow(props: { label: string; amount: number; selected: boolean }) {
  const text = { fontSize: 14, fontWeight: props.selected ? '800' : '500', color: colors.ink } as const;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 18 }}>
        {props.selected && <Icon name="check-circle" size={18} color={colors.green} />}
      </View>
      <Text style={[text, { flex: 1 }]}>{props.label}</Text>
      <Text style={text}>{formatZar(props.amount)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  storeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 8,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  storeButton: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 14,
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  itemTotal: { minWidth: 72, textAlign: 'right', fontSize: 15, fontWeight: '800', color: colors.ink },
  footer: {
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cardBox: { gap: 8, padding: 12, borderRadius: 14, backgroundColor: colors.greenPale },
  cardNote: { fontSize: 13, fontWeight: '700', color: colors.greenDark },
  total: { fontSize: 24, fontWeight: '800', color: colors.green },
});
