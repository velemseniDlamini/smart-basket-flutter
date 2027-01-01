import * as Print from 'expo-print';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Header } from '../components/ui.tsx';
import { formatZar } from '../lib/basket.ts';
import { formatDate, receiptHtml, type Receipt } from '../lib/receipt.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

export function ReceiptScreen({ receipt }: { receipt: Receipt }) {
  const { setPage } = useApp();
  const insets = useSafeAreaInsets();
  const [printing, setPrinting] = useState(false);

  const print = async () => {
    setPrinting(true);
    try {
      await Print.printAsync({ html: receiptHtml(receipt) });
    } catch (error) {
      // iOS reports closing the print window as an error.
      const reason = error instanceof Error ? error.message : '';
      if (!/did not complete|cancel/i.test(reason)) Alert.alert('Could not print receipt', reason);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Header title="Receipt saved" onBack={() => setPage(null)} />
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View style={styles.paper}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink }}>{receipt.store_name}</Text>
          <Text style={{ marginTop: 4, color: colors.muted }}>{formatDate(receipt.created_at)}</Text>
          <View style={styles.line} />
          {receipt.items.map((item, index) => (
            <View key={index} style={styles.row}>
              <Text style={{ flex: 1, color: colors.ink }}>
                {item.name} x{item.quantity}
              </Text>
              <Text style={{ color: colors.ink }}>{formatZar(item.line_total)}</Text>
            </View>
          ))}
          <View style={styles.line} />
          <View style={styles.row}>
            <Text style={styles.total}>TOTAL</Text>
            <Text style={styles.total}>{formatZar(receipt.total)}</Text>
          </View>
        </View>
      </ScrollView>
      <Button
        icon="print"
        label="Print or save PDF"
        busy={printing}
        onPress={print}
        style={{ marginHorizontal: 20, marginBottom: insets.bottom + 12 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { padding: 20, borderRadius: 18, backgroundColor: colors.white },
  line: { height: 1, marginVertical: 14, backgroundColor: colors.border },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 },
  total: { fontSize: 17, fontWeight: '800', color: colors.ink },
});
