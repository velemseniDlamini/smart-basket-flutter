import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalculatorButton } from '../components/Calculator.tsx';
import { Icon, IconButton } from '../components/ui.tsx';
import { catalog, categories } from '../lib/data.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

/** What the shopper plans to buy. */
export function ListScreen() {
  const app = useApp();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const onList = new Set(app.list.map((item) => item.name.toLowerCase()));
  const suggestions = catalog.filter(
    (product) =>
      (!app.category || product.category === app.category) && !onList.has(product.name.toLowerCase()),
  );
  const items = [...app.list].sort((a, b) => Number(a.done) - Number(b.done));

  const add = (name: string) => {
    app.addToList(name);
    setText('');
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ gap: 14, padding: 20, paddingTop: insets.top + 12, paddingBottom: 24 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text accessibilityRole="header" style={styles.title}>
          Shopping list
        </Text>
        {app.list.some((item) => item.done) && (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={app.clearDone}>
            <Text style={{ fontWeight: '700', color: colors.green }}>Clear ticked</Text>
          </Pressable>
        )}
        <CalculatorButton />
      </View>

      <View style={styles.entry}>
        <TextInput
          accessibilityLabel="Add an item"
          placeholder="Add an item"
          placeholderTextColor={colors.muted}
          value={text}
          onChangeText={setText}
          // Fast typing can be ahead of the state, so this takes the field's own text.
          onSubmitEditing={({ nativeEvent }) => add(nativeEvent.text)}
          submitBehavior="submit"
          returnKeyType="done"
          maxLength={80}
          style={{ flex: 1, minHeight: 50, paddingHorizontal: 14, fontSize: 16, color: colors.ink }}
        />
        <IconButton icon="add" label="Add to list" color={colors.green} onPress={() => add(text)} />
      </View>

      {items.length > 0 ? (
        <View style={styles.card}>
          {items.map((item) => (
            <View key={item.name} style={styles.item}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={item.name}
                accessibilityState={{ checked: item.done }}
                onPress={() => app.toggleListItem(item.name)}
                style={styles.check}
              >
                <Icon
                  name={item.done ? 'check-box' : 'check-box-outline-blank'}
                  color={item.done ? colors.green : colors.muted}
                />
                <Text
                  style={[
                    { flex: 1, fontSize: 16, color: colors.ink },
                    item.done && { color: colors.muted, textDecorationLine: 'line-through' },
                  ]}
                >
                  {item.name}
                </Text>
              </Pressable>
              <IconButton
                icon="close"
                size={20}
                label={`Remove ${item.name}`}
                color={colors.muted}
                onPress={() => app.removeListItem(item.name)}
              />
            </View>
          ))}
        </View>
      ) : (
        <Text style={{ paddingVertical: 12, lineHeight: 20, color: colors.muted }}>
          Your list is empty. Type an item above, or tap one below.
        </Text>
      )}

      <Text accessibilityRole="header" style={styles.heading}>
        Quick add
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -20 }}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
      >
        {[null, ...categories.map((category) => category.name)].map((name) => {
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
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {suggestions.map((product) => (
          <Pressable
            key={product.name}
            accessibilityRole="button"
            accessibilityLabel={`Add ${product.name}`}
            onPress={() => app.addToList(product.name)}
            style={styles.suggestion}
          >
            <Text style={{ fontSize: 15, color: colors.ink }}>
              {product.emoji} {product.name}
            </Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { flex: 1, fontSize: 28, fontWeight: '800', color: colors.ink },
  heading: { marginTop: 8, fontSize: 18, fontWeight: '800', color: colors.ink },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  card: { borderRadius: 18, paddingVertical: 4, backgroundColor: colors.white },
  item: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 4 },
  check: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  suggestion: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 14,
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
});
