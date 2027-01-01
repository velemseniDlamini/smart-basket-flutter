import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';
import { Button, Field, Sheet } from './ui.tsx';

/** Adds a shop that isn't in the app, such as a local butchery. */
export function AddShopSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { addShop, stores } = useApp();
  const [name, setName] = useState('');
  const [hasCard, setHasCard] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const clean = name.trim().replace(/\s+/g, ' ');
  const taken = stores.some((store) => store.name.toLowerCase() === clean.toLowerCase());
  const error = !clean ? 'Enter the name of the shop' : taken ? 'You already have this shop' : undefined;

  const close = () => {
    setName('');
    setHasCard(false);
    setSubmitted(false);
    onClose();
  };
  const save = () => {
    setSubmitted(true);
    if (error) return;
    addShop(clean, hasCard);
    close();
  };

  return (
    <Sheet visible={visible} onClose={close}>
      <Text style={styles.title}>Add a shop</Text>
      <Field
        label="Shop name"
        icon="storefront"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        maxLength={40}
        error={submitted ? error : undefined}
      />
      <Pressable accessible={false} onPress={() => setHasCard(!hasCard)} style={styles.row}>
        <Text style={{ flex: 1, fontSize: 15, color: colors.ink }}>I have this shop's savings card</Text>
        <Switch
          accessibilityLabel="I have this shop's savings card"
          value={hasCard}
          onValueChange={setHasCard}
          trackColor={{ true: colors.green }}
        />
      </Pressable>
      <View style={{ marginTop: 16 }}>
        <Button label="Save shop" onPress={save} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: 16, fontSize: 20, fontWeight: '800', color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
});
