import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  cardTitle,
  formatCardNumber,
  maskCardNumber,
  programs,
  type ProgramId,
  type SavingsCard,
} from '../lib/data.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';
import { Barcode } from './Barcode.tsx';
import { Button, Field, Icon, Sheet } from './ui.tsx';

/** Wallet-style card. Tapping it shows the barcode for the till. */
export function CardFace({ card, compact = false }: { card: SavingsCard; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const program = programs[card.program] ?? programs.other;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${cardTitle(card)}, show barcode`}
        onPress={() => setOpen(true)}
      >
        <LinearGradient
          colors={[program.color, program.dark]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.face, compact ? styles.compact : styles.full]}
        >
          <View style={{ flexDirection: 'row' }}>
            <Text numberOfLines={1} style={[styles.faceTitle, { fontSize: compact ? 14 : 18 }]}>
              {cardTitle(card)}
            </Text>
            <Icon name="loyalty" size={compact ? 18 : 24} color="rgba(255,255,255,0.75)" />
          </View>
          <View>
            <Text style={[styles.faceNumber, { fontSize: compact ? 14 : 20 }]}>
              {compact ? maskCardNumber(card.number) : formatCardNumber(card.number)}
            </Text>
            <Text style={{ marginTop: 6, fontSize: 12, color: 'rgba(255,255,255,0.8)' }}>
              Tap to show barcode
            </Text>
          </View>
        </LinearGradient>
      </Pressable>
      <BarcodeSheet card={card} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

function BarcodeSheet(props: { card: SavingsCard; visible: boolean; onClose: () => void }) {
  const { card } = props;
  const { removeCard } = useApp();
  const [copied, setCopied] = useState(false);

  const remove = () =>
    Alert.alert('Remove card?', `Remove ${cardTitle(card)} from this phone?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => removeCard(card.id) },
    ]);

  return (
    <Sheet visible={props.visible} onClose={props.onClose}>
      <Text style={styles.sheetTitle}>{cardTitle(card)}</Text>
      <Text style={styles.sheetNote}>Show this barcode to the cashier</Text>
      <View style={styles.barcode}>
        <Barcode value={card.number} height={110} />
      </View>
      <Text selectable style={styles.number}>
        {formatCardNumber(card.number)}
      </Text>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button
          variant="outlined"
          icon="content-copy"
          label={copied ? 'Copied' : 'Copy'}
          onPress={() => Clipboard.setStringAsync(card.number).then(() => setCopied(true))}
          style={{ flex: 1 }}
        />
        <Button
          variant="outlined"
          icon="delete-outline"
          label="Remove"
          color={colors.red}
          onPress={remove}
          style={{ flex: 1 }}
        />
      </View>
    </Sheet>
  );
}

export function AddCardSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { addCard } = useApp();
  const [program, setProgram] = useState<ProgramId>('shopriteXtraSavings');
  const [number, setNumber] = useState('');
  const [nickname, setNickname] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const digits = number.replace(/\D/g, '');
  const valid = digits.length >= 6 && digits.length <= 24;

  const close = () => {
    setNumber('');
    setNickname('');
    setSubmitted(false);
    onClose();
  };
  const save = () => {
    setSubmitted(true);
    if (!valid) return;
    addCard({ program, number: digits, nickname: nickname.trim() });
    close();
  };

  return (
    <Sheet visible={visible} onClose={close}>
      <Text style={[styles.sheetTitle, { textAlign: 'left' }]}>Add savings card</Text>
      <Text style={[styles.sheetNote, { textAlign: 'left' }]}>Saved only on this phone.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 18 }}>
        {(Object.keys(programs) as ProgramId[]).map((id) => (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityState={{ selected: program === id }}
            onPress={() => setProgram(id)}
            style={[styles.chip, program === id && { backgroundColor: programs[id].color }]}
          >
            <Text style={{ fontWeight: '600', color: program === id ? colors.white : colors.ink }}>
              {programs[id].label}
            </Text>
          </Pressable>
        ))}
      </View>
      <Field
        label="Card number"
        icon="credit-card"
        value={number}
        onChangeText={setNumber}
        keyboardType="number-pad"
        error={submitted && !valid ? 'Enter the number printed under the barcode' : undefined}
      />
      <Field
        label="Nickname (optional)"
        icon="edit"
        value={nickname}
        onChangeText={setNickname}
        autoCapitalize="words"
        maxLength={40}
      />
      <Button label="Save card" onPress={save} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  face: { borderRadius: 20, justifyContent: 'space-between' },
  compact: { width: 210, height: 120, padding: 14 },
  full: { width: '100%', aspectRatio: 1.9, padding: 20 },
  faceTitle: { flex: 1, color: colors.white, fontWeight: '800' },
  faceNumber: { color: colors.white, fontWeight: '600', letterSpacing: 1.5 },
  sheetTitle: { fontSize: 20, fontWeight: '800', textAlign: 'center', color: colors.ink },
  sheetNote: { marginTop: 4, textAlign: 'center', color: colors.muted },
  // The white padding doubles as the quiet zone scanners need beside the bars.
  barcode: {
    marginTop: 20,
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  number: {
    marginVertical: 16,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 2,
    textAlign: 'center',
    color: colors.ink,
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    justifyContent: 'center',
    backgroundColor: '#F0F1EE',
  },
});
