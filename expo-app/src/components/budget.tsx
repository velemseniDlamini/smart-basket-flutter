import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatZar, parsePrice } from '../lib/basket.ts';
import { budgetState } from '../lib/budget.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';
import { Button, Field, Icon, Sheet } from './ui.tsx';

/** Shows how much of the budget is left, and opens the sheet that sets it. */
export function BudgetBar() {
  const { budget, total } = useApp();
  const [editing, setEditing] = useState(false);
  const state = budget ? budgetState(total, budget) : null;
  const words = !state
    ? 'Set a budget for this trip'
    : state.level === 'over'
      ? `${formatZar(-state.left)} over your ${formatZar(budget!)} budget`
      : `${formatZar(state.left)} left of ${formatZar(budget!)}`;
  const fill = { ok: colors.green, near: colors.amber, over: colors.red };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${words}. Change budget`}
        hitSlop={6}
        onPress={() => setEditing(true)}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon
            name={state && state.level !== 'ok' ? 'warning' : 'savings'}
            size={18}
            color={state?.level === 'over' ? colors.red : colors.muted}
          />
          <Text
            accessibilityLiveRegion="polite"
            style={{
              flex: 1,
              fontSize: 14,
              fontWeight: '700',
              color: state?.level === 'over' ? colors.red : colors.ink,
            }}
          >
            {words}
          </Text>
          <Icon name="edit" size={16} color={colors.muted} />
        </View>
        {state && (
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${state.used * 100}%`, backgroundColor: fill[state.level] }]} />
          </View>
        )}
      </Pressable>
      <BudgetSheet visible={editing} onClose={() => setEditing(false)} />
    </>
  );
}

function BudgetSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { budget, setBudget } = useApp();
  const [text, setText] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const value = text ?? (budget ? String(budget) : '');
  const amount = parsePrice(value);

  const close = () => {
    setText(null);
    setSubmitted(false);
    onClose();
  };
  const save = () => {
    setSubmitted(true);
    if (amount === null) return;
    setBudget(amount);
    close();
  };

  return (
    <Sheet visible={visible} onClose={close}>
      <Text style={styles.title}>Budget for a trip</Text>
      <Field
        label="Amount in rand"
        icon="savings"
        value={value}
        onChangeText={setText}
        keyboardType="decimal-pad"
        error={submitted && amount === null ? 'Enter an amount, such as 500' : undefined}
      />
      <Button label="Save budget" onPress={save} />
      {budget !== null && (
        <Button
          variant="text"
          label="Remove budget"
          color={colors.red}
          onPress={() => {
            setBudget(null);
            close();
          }}
        />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: 16, fontSize: 20, fontWeight: '800', color: colors.ink },
  track: { height: 8, marginTop: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.border },
  fill: { height: 8, borderRadius: 4 },
});
