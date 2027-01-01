import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatZar, parsePrice } from '../lib/basket.ts';
import { tillDifference } from '../lib/budget.ts';
import type { Receipt } from '../lib/receipt.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';
import { Button, Field, Icon } from './ui.tsx';

/** Compares what the till charged with the shelf prices on a receipt. */
export function TillCheck({ receipt }: { receipt: Receipt }) {
  const { till, setTill } = useApp();
  const [text, setText] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const charged = till[receipt.id];
  const amount = parsePrice(text);

  if (charged !== undefined) {
    const difference = tillDifference(receipt.total, charged);
    const more = difference > 0;
    return (
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name={more ? 'warning' : 'check-circle'} color={more ? colors.red : colors.green} />
          <Text style={[styles.title, { flex: 1 }]}>
            {difference === 0
              ? 'The till matched your total'
              : `The till charged ${formatZar(Math.abs(difference))} ${more ? 'more' : 'less'}`}
          </Text>
        </View>
        <Text style={styles.body}>
          Your total was {formatZar(receipt.total)} and the till charged {formatZar(charged)}.
          {more &&
            ' Compare your slips line by line. Bags, items you did not scan and wrong quantities count too. If a shelf price was lower, ask the shop to correct it.'}
        </Text>
        <Button variant="text" label="Change amount" onPress={() => setTill(receipt.id, null)} />
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Did the till charge the right amount?</Text>
      <Text style={styles.body}>Type the total from your till slip to compare it.</Text>
      <Field
        label="Till total"
        icon="point-of-sale"
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        error={submitted && amount === null ? 'Enter the total, such as 249.90' : undefined}
      />
      <Button
        label="Compare"
        onPress={() => {
          setSubmitted(true);
          if (amount !== null) setTill(receipt.id, amount);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, marginTop: 14, padding: 18, borderRadius: 18, backgroundColor: colors.white },
  title: { fontSize: 16, fontWeight: '800', color: colors.ink },
  body: { fontSize: 14, lineHeight: 20, color: colors.ink },
});
