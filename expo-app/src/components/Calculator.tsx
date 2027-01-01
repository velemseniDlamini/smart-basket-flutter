import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { formatZar } from '../lib/basket.ts';
import { answerText, EMPTY_CALC, insertNumber, press, type CalcKey } from '../lib/calculator.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';
import { Button, IconButton, Sheet } from './ui.tsx';

const rows: CalcKey[][] = [
  ['C', '⌫', '%', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '−'],
  ['1', '2', '3', '+'],
  ['0', '.', '='],
];
const spoken: Partial<Record<CalcKey, string>> = {
  C: 'Clear',
  '⌫': 'Delete last digit',
  '%': 'Percent',
  '÷': 'Divide',
  '×': 'Multiply',
  '−': 'Minus',
  '+': 'Plus',
  '.': 'Point',
  '=': 'Equals',
};

export function CalculatorButton({ color = colors.ink, style }: { color?: string; style?: StyleProp<ViewStyle> }) {
  const { setCalculating } = useApp();
  return (
    <IconButton
      icon="calculate"
      label="Calculator"
      color={color}
      style={style}
      onPress={() => {
        Keyboard.dismiss();
        setCalculating(true);
      }}
    />
  );
}

/** Stays in place while closed, so the sum is still there when it opens again. */
export function Calculator() {
  const { calculating, setCalculating, total } = useApp();
  const [calc, setCalc] = useState(EMPTY_CALC);
  return (
    <Sheet visible={calculating} onClose={() => setCalculating(false)}>
      <Text numberOfLines={2} style={styles.sum}>
        {calc.tokens.join(' ').replace(/(^| )-/g, '$1−')}
      </Text>
      <Text
        accessibilityLiveRegion="polite"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={styles.answer}
      >
        {answerText(calc)}
      </Text>
      {total > 0 && (
        <Button
          variant="text"
          icon="shopping-basket"
          label={`Use basket total ${formatZar(total)}`}
          onPress={() => setCalc((now) => insertNumber(now, total))}
        />
      )}
      <View style={{ gap: 8, marginTop: 8 }}>
        {rows.map((row) => (
          <View key={row[0]} style={{ flexDirection: 'row', gap: 8 }}>
            {row.map((key) => {
              const isDigit = /[\d.]/.test(key);
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={spoken[key] ?? key}
                  onPress={() => setCalc((now) => press(now, key))}
                  style={({ pressed }) => [
                    styles.key,
                    key === '0' && styles.wide,
                    !isDigit && { backgroundColor: colors.greenPale },
                    key === '=' && { backgroundColor: colors.green },
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <Text
                    allowFontScaling={false}
                    style={[
                      styles.keyText,
                      !isDigit && { color: colors.greenDark },
                      key === '=' && { color: colors.white },
                    ]}
                  >
                    {key}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sum: { minHeight: 22, textAlign: 'right', fontSize: 16, color: colors.muted },
  answer: { marginTop: 4, textAlign: 'right', fontSize: 38, fontWeight: '800', color: colors.ink },
  key: {
    flex: 1,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.field,
  },
  /** Two keys wide, with the gap between them. */
  wide: { flexGrow: 2, flexBasis: 8 },
  keyText: { fontSize: 22, fontWeight: '700', color: colors.ink },
});
