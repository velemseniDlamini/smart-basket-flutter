import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Header, Icon } from '../components/ui.tsx';
import { formatZar } from '../lib/basket.ts';
import { tillDifference } from '../lib/budget.ts';
import { analyse, type Insights, type Period, type ProductTrend } from '../lib/insights.ts';
import { formatDate, type Receipt } from '../lib/receipt.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

const PRODUCTS_SHOWN = 6;
const RECEIPTS_SHOWN = 10;
const trips = (count: number) => `${count} ${count === 1 ? 'trip' : 'trips'}`;

export function InsightsScreen() {
  const { closePage, loadReceipts } = useApp();
  const insets = useSafeAreaInsets();
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    loadReceipts()
      .then(setReceipts)
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Please try again.'));
  }, [loadReceipts]);
  useEffect(load, [load]);

  return (
    <View style={{ flex: 1 }}>
      <Header title="Your spending" onBack={closePage} />
      {receipts?.length ? (
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: insets.bottom + 24 }}>
          <Report insights={analyse(receipts)} />
          <TillSummary receipts={receipts} />
          <History receipts={receipts} />
        </ScrollView>
      ) : (
        <View style={styles.center}>
          {error ? (
            <>
              <Text style={styles.centerTitle}>Could not load your receipts</Text>
              <Text style={styles.centerText}>{error}</Text>
              <Button label="Try again" onPress={load} />
            </>
          ) : receipts ? (
            <>
              <Icon name="insights" size={72} color="#A5D6A7" />
              <Text style={styles.centerTitle}>No receipts yet</Text>
              <Text style={styles.centerText}>
                Generate a receipt from your basket and your spending trends will show here.
              </Text>
            </>
          ) : (
            <ActivityIndicator size="large" color={colors.green} />
          )}
        </View>
      )}
    </View>
  );
}

function Report({ insights }: { insights: Insights }) {
  const { month, products, stores } = insights;
  const changed = products.filter((product) => product.change);
  return (
    <>
      <Card title="This month so far">
        <Text style={styles.hero}>{formatZar(month.total)}</Text>
        <Text style={styles.body}>{monthTrend(month)}</Text>
        <View style={styles.tiles}>
          <Tile label="Trips, all time" value={String(insights.trips)} />
          <Tile label="Average trip" value={formatZar(insights.averageTrip)} />
        </View>
      </Card>

      <Spending weeks={insights.weeks} months={insights.months} />

      {(insights.saved > 0 || insights.missed > 0) && (
        <Card title="Savings cards">
          {insights.saved > 0 && (
            <Text style={styles.body}>Your cards have saved you {formatZar(insights.saved)}.</Text>
          )}
          {insights.missed > 0 && (
            <Text style={styles.body}>
              You could have saved {formatZar(insights.missed)} more by using a card.
            </Text>
          )}
        </Card>
      )}

      <Card title="What you buy most">
        {products.slice(0, PRODUCTS_SHOWN).map((product) => (
          <Line
            key={product.name}
            title={product.name}
            subtitle={habit(product)}
            value={formatZar(product.spent)}
          />
        ))}
      </Card>

      {changed.length > 0 && (
        <Card title="Price changes">
          {changed.slice(0, PRODUCTS_SHOWN).map(({ name, change }) => {
            const up = change!.to > change!.from;
            return (
              <Line
                key={name}
                title={name}
                subtitle={`Was ${formatZar(change!.from)}, now ${formatZar(change!.to)}`}
                value={`${formatZar(Math.abs(change!.to - change!.from))} ${up ? 'more' : 'less'}`}
                icon={up ? 'trending-up' : 'trending-down'}
                iconColor={up ? colors.red : colors.green}
              />
            );
          })}
        </Card>
      )}

      {stores.length > 1 && (
        <Card title="Where you shop">
          {stores.map((store) => (
            <Line
              key={store.name}
              title={store.name}
              subtitle={trips(store.trips)}
              value={formatZar(store.total)}
            />
          ))}
        </Card>
      )}
    </>
  );
}

function monthTrend({ total, previous }: Insights['month']) {
  if (previous === null) return 'No trips by this day last month, so there is nothing to compare yet.';
  const difference = total - previous;
  if (Math.abs(difference) < 0.005) return 'The same as by this day last month.';
  return `${formatZar(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'} than by this day last month.`;
}

function habit({ quantity, trips: count, everyDays }: ProductTrend) {
  const bought = `Bought ${quantity} on ${trips(count)}`;
  if (!everyDays) return bought;
  return `${bought}, about every ${everyDays === 1 ? 'day' : `${everyDays} days`}`;
}

/** Totals for the last six weeks or months. Tapping a bar shows its details. */
function Spending({ weeks, months }: { weeks: Period[]; months: Period[] }) {
  const [by, setBy] = useState<'Weeks' | 'Months'>('Weeks');
  const [selected, setSelected] = useState(5);
  const periods = by === 'Weeks' ? weeks : months;
  const highest = Math.max(...periods.map((period) => period.total), 1);
  const open = periods[selected];
  return (
    <Card title="Spending over time">
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['Weeks', 'Months'] as const).map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: by === option }}
            onPress={() => {
              setBy(option);
              setSelected(5);
            }}
            style={[styles.chip, by === option && { backgroundColor: colors.greenLight }]}
          >
            <Text style={{ fontWeight: '700', color: by === option ? colors.greenDark : colors.muted }}>
              {option}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.chart}>
        {periods.map((period, index) => (
          <Pressable
            key={period.label}
            accessibilityRole="button"
            accessibilityLabel={`${period.label}, ${formatZar(period.total)}, ${trips(period.trips)}`}
            accessibilityState={{ selected: index === selected }}
            onPress={() => setSelected(index)}
            style={styles.column}
          >
            <Text allowFontScaling={false} numberOfLines={1} style={styles.barValue}>
              {period.total > 0 ? `R${Math.round(period.total)}` : ''}
            </Text>
            <View
              style={[
                styles.bar,
                { height: period.total > 0 ? Math.max(4, (period.total / highest) * 120) : 0 },
                index !== selected && { opacity: 0.55 },
              ]}
            />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {periods.map((period, index) => (
          <Text
            key={period.label}
            allowFontScaling={false}
            style={[styles.barLabel, index === selected && { fontWeight: '800', color: colors.ink }]}
          >
            {period.label}
          </Text>
        ))}
      </View>
      <Text style={styles.body}>
        {by === 'Weeks' ? `Week from ${open.label}` : open.label}: {formatZar(open.total)} on {trips(open.trips)}
      </Text>
    </Card>
  );
}

/** What the tills charged against the shelf prices, for the trips that were compared. */
function TillSummary({ receipts }: { receipts: Receipt[] }) {
  const { till } = useApp();
  const checked = receipts.filter((receipt) => till[receipt.id] !== undefined);
  if (!checked.length) return null;
  const differences = checked.map((receipt) => tillDifference(receipt.total, till[receipt.id]));
  const over = differences.filter((difference) => difference > 0);
  return (
    <Card title="Till checks">
      <Text style={styles.body}>
        {over.length
          ? `The till charged more than your total on ${over.length} of ${trips(checked.length)}, by ${formatZar(
              over.reduce((sum, difference) => sum + difference, 0),
            )} altogether.`
          : `The till never charged more than your total on ${trips(checked.length)}.`}
      </Text>
    </Card>
  );
}

function History({ receipts }: { receipts: Receipt[] }) {
  const { setPage } = useApp();
  const [all, setAll] = useState(false);
  return (
    <Card title="Past receipts">
      {receipts.slice(0, all ? undefined : RECEIPTS_SHOWN).map((receipt) => (
        <Pressable
          key={receipt.id}
          accessibilityRole="button"
          onPress={() => setPage({ type: 'receipt', receipt, fromHistory: true })}
        >
          <Line
            title={receipt.store_name}
            subtitle={formatDate(receipt.created_at)}
            value={formatZar(receipt.total)}
            icon="receipt-long"
            iconColor={colors.muted}
          />
        </Pressable>
      ))}
      {!all && receipts.length > RECEIPTS_SHOWN && (
        <Button variant="text" label={`Show all ${receipts.length}`} onPress={() => setAll(true)} />
      )}
    </Card>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.cardTitle}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
      <Text style={{ marginTop: 2, fontSize: 18, fontWeight: '800', color: colors.ink }}>{value}</Text>
    </View>
  );
}

function Line(props: {
  title: string;
  subtitle: string;
  value: string;
  icon?: 'trending-up' | 'trending-down' | 'receipt-long';
  iconColor?: string;
}) {
  return (
    <View style={styles.line}>
      {props.icon && <Icon name={props.icon} size={22} color={props.iconColor} />}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>
          {props.title}
        </Text>
        <Text style={{ marginTop: 2, fontSize: 13, color: colors.muted }}>{props.subtitle}</Text>
      </View>
      <Text style={{ fontSize: 15, fontWeight: '800', color: colors.ink }}>{props.value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  centerTitle: { fontSize: 20, fontWeight: '800', textAlign: 'center', color: colors.ink },
  centerText: { fontSize: 15, lineHeight: 22, textAlign: 'center', color: colors.muted },
  card: { gap: 10, padding: 18, borderRadius: 18, backgroundColor: colors.white },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  hero: { fontSize: 32, fontWeight: '800', color: colors.ink },
  body: { fontSize: 14, lineHeight: 20, color: colors.ink },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 4 },
  tile: { flex: 1, padding: 12, borderRadius: 12, backgroundColor: colors.field },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    justifyContent: 'center',
    backgroundColor: colors.field,
  },
  chart: {
    flexDirection: 'row',
    height: 148,
    marginTop: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: 24, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: colors.green },
  barValue: { marginBottom: 4, fontSize: 11, color: colors.ink },
  barLabel: { flex: 1, fontSize: 11, textAlign: 'center', color: colors.muted },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
});
