import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { Alert, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { StoreLogo } from '../components/StoreLogo.tsx';
import { Button, Header, Icon } from '../components/ui.tsx';
import { formatZar } from '../lib/basket.ts';
import {
  formatDate,
  cardSavings,
  receiptHtml,
  receiptStore,
  SLIP_NOTICE,
  slipFileName,
  type Receipt,
} from '../lib/receipt.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

/** Makes the slip a PDF and opens the share sheet, which has "Save to Files". */
async function saveSlip(receipt: Receipt) {
  const printed = await Print.printToFileAsync({ html: receiptHtml(receipt) });
  const pdf = new File(Paths.cache, slipFileName(receipt));
  await new File(printed.uri).move(pdf, { overwrite: true });
  await Sharing.shareAsync(pdf.uri, { mimeType: 'application/pdf', dialogTitle: 'Save slip' });
}

export function ReceiptScreen({ receipt, fromHistory }: { receipt: Receipt; fromHistory?: boolean }) {
  const { closePage } = useApp();
  const insets = useSafeAreaInsets();
  const [viewing, setViewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const store = receiptStore(receipt);
  const { saved, missed } = cardSavings(receipt.items);
  const count = receipt.items.reduce((sum, item) => sum + item.quantity, 0);

  // Android's back button returns from the slip before closing the page.
  useEffect(() => {
    if (!viewing) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setViewing(false);
      return true;
    });
    return () => subscription.remove();
  }, [viewing]);

  const save = async () => {
    setSaving(true);
    try {
      await saveSlip(receipt);
    } catch (error) {
      Alert.alert('Could not save slip', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const print = async () => {
    setPrinting(true);
    try {
      await Print.printAsync({ html: receiptHtml(receipt) });
    } catch (error) {
      // iOS reports closing the print window as an error.
      const reason = error instanceof Error ? error.message : '';
      if (!/did not complete|cancel/i.test(reason)) Alert.alert('Could not print slip', reason);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Header
        title={viewing ? 'Your slip' : fromHistory ? 'Receipt' : 'Receipt ready'}
        onBack={() => (viewing ? setViewing(false) : closePage())}
      />
      {viewing ? (
        <WebView
          source={{ html: receiptHtml(receipt) }}
          originWhitelist={['about:blank']}
          javaScriptEnabled={false}
          style={{ flex: 1, backgroundColor: colors.white }}
        />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <View style={styles.card}>
            {store ? <StoreLogo id={store.id} /> : <Icon name="receipt-long" size={50} color={colors.green} />}
            <Text style={styles.title}>
              {fromHistory ? `${receipt.store_name} slip` : `Your ${receipt.store_name} slip is ready`}
            </Text>
            <Text style={{ color: colors.muted }}>{formatDate(receipt.created_at)}</Text>
            <Text style={styles.total}>{formatZar(receipt.total)}</Text>
            <Text style={{ color: colors.muted }}>
              {count} {count === 1 ? 'item' : 'items'}
            </Text>
            {saved > 0 && (
              <Text style={styles.savings}>
                Your card saved {formatZar(saved)}. Without it: {formatZar(receipt.total + saved)}
              </Text>
            )}
            {missed > 0 && (
              <Text style={styles.savings}>
                With a savings card: {formatZar(receipt.total - missed)} ({formatZar(missed)} less)
              </Text>
            )}
            <Text style={styles.notice}>{SLIP_NOTICE}</Text>
          </View>
          <Button
            variant="text"
            icon="print"
            label="Print"
            busy={printing}
            disabled={saving}
            onPress={print}
            style={{ marginTop: 12 }}
          />
        </ScrollView>
      )}
      <View style={[styles.actions, { paddingBottom: insets.bottom + 12 }]}>
        {!viewing && (
          <Button
            variant="outlined"
            icon="visibility"
            label="View slip"
            onPress={() => setViewing(true)}
            style={{ flex: 1 }}
          />
        )}
        <Button icon="save-alt" label="Save slip" busy={saving} disabled={printing} onPress={save} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', padding: 28, borderRadius: 18, backgroundColor: colors.white },
  title: { marginTop: 18, marginBottom: 4, fontSize: 18, fontWeight: '800', textAlign: 'center', color: colors.ink },
  total: { marginTop: 16, fontSize: 30, fontWeight: '800', color: colors.green },
  savings: { marginTop: 12, fontSize: 14, fontWeight: '600', textAlign: 'center', color: colors.ink },
  notice: { marginTop: 18, fontSize: 13, lineHeight: 18, textAlign: 'center', color: colors.muted },
  actions: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 12 },
});
