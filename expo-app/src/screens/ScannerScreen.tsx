import { Accelerometer } from 'expo-sensors';
import { CameraView, useCameraPermissions, type BarcodeScanningResult, type BarcodeType } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalculatorButton } from '../components/Calculator.tsx';
import { Button, IconButton } from '../components/ui.tsx';
import { formatZar, parsePrice } from '../lib/basket.ts';
import { feel, isSettled, sameLabel, waitFor, type Seen, type Steady } from '../lib/autoscan.ts';
import { budgetState } from '../lib/budget.ts';
import { cropToFrame, type Rect, type Size } from '../lib/crop.ts';
import type { KnownProduct } from '../lib/known.ts';
import { formatDate } from '../lib/receipt.ts';
import { analyzeImage } from '../services/vision.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

const PHOTO_WIDTH = 1280;
const CROPPED_WIDTH = 1024;
/** How often to check if a photo can be taken, and how often the phone's movement is read. */
const TICK_MS = 150;
/** Without a motion sensor, or when nothing was found, the wait before looking again. */
const LOOK_AGAIN_MS = 5000;
/** Photos of nothing in a row before the phone has to move first. */
const MAX_EMPTY = 3;
/** The camera can still be on a label this long after it was handled. */
const SAME_LABEL_MS = 20_000;
/** A barcode belongs to a photo only if it was in view just before it. */
const BARCODE_FRESH_MS = 1500;
const BARCODES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'code128'];

/** A product waiting for the shopper to check it. */
type Draft = {
  id: number;
  name: string;
  price: string;
  cardPrice: string;
  barcode?: string;
  note?: string;
  /** What the reader saw, before any corrections. */
  seen?: Seen;
};
export function ScannerScreen() {
  const app = useApp();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const frame = useRef<ComponentRef<typeof View>>(null);
  const view = useRef<Size>(screen);
  const closing = useRef(new AbortController());
  /** Null when the phone has no motion sensor. */
  const steady = useRef<Steady | null>(null);
  const sent = useRef<number[]>([]);
  /** Photos in a row with no price in them. */
  const empty = useRef(0);
  /** Labels added or skipped a moment ago. */
  const handled = useRef<(Seen & { at: number })[]>([]);
  const nextId = useRef(0);
  /** When each barcode was last in view. */
  const barcodes = useRef(new Map<string, number>());
  const [ready, setReady] = useState(false);
  /** A photo is being taken or read. */
  const [busy, setBusy] = useState(false);
  /** The keyboard is open. */
  const [typing, setTyping] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const [known, setKnown] = useState<(KnownProduct & { code: string }) | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    closing.current = controller;
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  useEffect(() => {
    Accelerometer.setUpdateInterval(TICK_MS);
    const subscription = Accelerometer.addListener((motion) => {
      steady.current = feel(steady.current, motion, Date.now());
    });
    return () => subscription.remove();
  }, []);

  const freshBarcodes = () =>
    [...barcodes.current].filter(([, at]) => Date.now() - at < BARCODE_FRESH_MS).map(([code]) => code);
  /** The barcode in view. With two labels it isn't clear which one is meant. */
  const currentBarcode = () => {
    const seen = freshBarcodes();
    return seen.length === 1 ? seen[0] : undefined;
  };

  const addDraft = (draft: Omit<Draft, 'id'>) =>
    setDrafts((all) => [...all, { ...draft, id: nextId.current++ }]);

  const takePhoto = async () => {
    const inside = await measure(frame.current);
    const photo = await camera.current!.takePictureAsync({ quality: 0.8, shutterSound: false });
    const crop = cropToFrame(photo, view.current, inside);
    const context = ImageManipulator.manipulate(photo.uri);
    if (crop) context.crop(crop);
    const width = crop ? CROPPED_WIDTH : PHOTO_WIDTH;
    if ((crop?.width ?? photo.width) > width) context.resize({ width });
    const image = await (
      await context.renderAsync()
    ).saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG });
    return image.base64 ?? '';
  };

  /** Photographs and reads the label in the frame. `asked` is true when the shopper tapped. */
  const scan = async (asked: boolean) => {
    if (busy || !camera.current) return;
    const { signal } = closing.current;
    const code = currentBarcode();
    setBusy(true);
    setProblem('');
    if (asked) empty.current = 0;
    sent.current = [...sent.current.slice(-20), Date.now()];
    if (steady.current) steady.current = { ...steady.current, moved: false };
    try {
      const image = await takePhoto();
      if (signal.aborted) return;
      const { products, unclearSaving } = await analyzeImage(image, signal);
      if (signal.aborted) return;
      if (!products.length) {
        empty.current += 1;
        setMessage('No price found. Move closer to one label.');
        return;
      }
      empty.current = 0;
      const recent = handled.current.filter(({ at }) => Date.now() - at < SAME_LABEL_MS);
      const fresh = products.filter(
        (product) => asked || !recent.some((other) => sameLabel(other, product)),
      );
      if (!fresh.length) {
        setMessage(`You already checked ${products[0].name}. Move to the next label.`);
        return;
      }
      setMessage('');
      setKnown(null);
      const note = unclearSaving
        ? 'There is a saving in this photo, but more than one label. Type the card price, or scan that label on its own.'
        : undefined;
      for (const product of fresh) {
        addDraft({
          name: product.name,
          price: product.price.toFixed(2),
          cardPrice: product.cardPrice?.toFixed(2) ?? '',
          // With several labels in the photo it isn't clear whose barcode it was.
          barcode: products.length === 1 ? code : undefined,
          note,
          seen: product,
        });
      }
    } catch (error) {
      if (signal.aborted) return;
      setProblem(error instanceof Error ? error.message : 'Could not read the label.');
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  };

  /** Scans by itself once the phone is held still on a label it hasn't photographed yet. */
  const look = () => {
    const now = Date.now();
    const since = now - (sent.current.at(-1) ?? 0);
    if (AppState.currentState !== 'active' || since < 1000) return;
    if (waitFor(sent.current, now)) {
      setMessage('That was a lot of scans. It carries on by itself in a few seconds.');
      return;
    }
    const waited = since >= LOOK_AGAIN_MS;
    const motion = steady.current;
    const again = waited && empty.current > 0 && empty.current < MAX_EMPTY;
    const settled = motion
      ? isSettled(motion, now) || (again && isSettled({ ...motion, moved: true }, now))
      : waited && empty.current < MAX_EMPTY;
    if (settled) scan(false);
  };
  const lookNow = useRef(look);
  useEffect(() => {
    lookNow.current = look;
  });
  // After an error it waits for a tap, so a broken connection isn't tried over and over.
  const scanning =
    ready && !busy && !typing && !drafts.length && !problem && !app.calculating;
  useEffect(() => {
    if (!scanning) return;
    const timer = setInterval(() => lookNow.current(), TICK_MS);
    return () => clearInterval(timer);
  }, [scanning]);

  const onBarcode = ({ data }: BarcodeScanningResult) => {
    const isNew = !freshBarcodes().includes(data);
    barcodes.current.set(data, Date.now());
    if (!isNew) return;
    const product = app.knownProduct(data);
    if (product) setKnown({ ...product, code: data });
  };

  const overBudget = !!app.budget && budgetState(app.total, app.budget).level === 'over';
  const draft = drafts[0];
  const unfinished = drafts.length;

  const close = useCallback(() => {
    if (!unfinished) {
      app.setPage(null);
      return;
    }
    Alert.alert('Close the scanner?', 'The product you are checking is not in your basket yet.', [
      { text: 'Keep scanning', style: 'cancel' },
      { text: 'Close', style: 'destructive', onPress: () => app.setPage(null) },
    ]);
  }, [unfinished, app.setPage]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => subscription.remove();
  }, [close]);

  const change = (id: number, next: Partial<Draft>) =>
    setDrafts((all) => all.map((other) => (other.id === id ? { ...other, ...next } : other)));
  const dismiss = (item: Draft) => {
    if (item.seen) handled.current = [...handled.current.slice(-9), { ...item.seen, at: Date.now() }];
    setDrafts((all) => all.filter((other) => other.id !== item.id));
  };

  const add = (item: Draft, price: number, cardPrice: number | null) => {
    const name = item.name.trim();
    app.addProduct(name, price, cardPrice);
    if (item.barcode) app.rememberProduct(item.barcode, name, price, cardPrice);
    dismiss(item);
    setMessage(`Added ${name}. Move to the next label.`);
  };

  if (!permission?.granted) {
    return (
      <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        {!permission ? (
          <ActivityIndicator color={colors.white} />
        ) : (
          <>
            <Text style={styles.permissionTitle}>Camera access needed</Text>
            <Text style={styles.permissionText}>
              Smart Basket uses the camera to read prices from shelf labels.
              {!permission.canAskAgain && ' Turn on Camera for this app in Settings.'}
            </Text>
            <Button
              label={permission.canAskAgain ? 'Allow camera' : 'Open Settings'}
              onPress={permission.canAskAgain ? requestPermission : () => Linking.openSettings()}
            />
            <Button variant="text" label="Close" textColor={colors.white} onPress={close} />
          </>
        )}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: '#000' }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        animateShutter={false}
        barcodeScannerSettings={{ barcodeTypes: BARCODES }}
        onBarcodeScanned={onBarcode}
        onLayout={({ nativeEvent }) => (view.current = nativeEvent.layout)}
        onCameraReady={() => setReady(true)}
        onMountError={({ message: reason }) => setProblem(`The camera could not start. ${reason}`)}
      />
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <IconButton icon="close" label="Close scanner" color={colors.white} onPress={close} style={styles.round} />
        <View style={[styles.pill, overBudget && { backgroundColor: colors.red }]}>
          <Text style={{ color: colors.white, fontWeight: '700' }}>
            Basket: {app.itemCount} · {formatZar(app.total)}
            {app.budget ? ` of ${formatZar(app.budget)}` : ''}
          </Text>
        </View>
        <CalculatorButton color={colors.white} style={styles.round} />
      </View>
      <View style={styles.frameArea} pointerEvents="none">
        <View ref={frame} collapsable={false} style={styles.frame} />
      </View>

      <View style={[styles.panel, { paddingBottom: insets.bottom + 14 }]}>
        {known && !draft && !busy && (
          <View style={styles.notice}>
            <Text style={{ flex: 1, fontSize: 13, color: colors.ink }}>
              <Text style={{ fontWeight: '800' }}>{known.name}</Text>
              {'\n'}Was {formatZar(known.price)} on {formatDate(known.seen).slice(0, 10)}
            </Text>
            <Button
              label="Use this"
              onPress={() => {
                addDraft({
                  name: known.name,
                  price: known.price.toFixed(2),
                  cardPrice: known.cardPrice?.toFixed(2) ?? '',
                  barcode: known.code,
                  seen: known,
                  note: 'This is the last price you added. Check that the label still says the same.',
                });
                setKnown(null);
              }}
              style={{ minHeight: 44 }}
            />
          </View>
        )}
        {draft && (
          <DraftRow
            key={draft.id}
            draft={draft}
            more={drafts.length - 1}
            last={draft.barcode ? app.knownProduct(draft.barcode) : null}
            onChange={(next) => change(draft.id, next)}
            onSkip={() => dismiss(draft)}
            onAdd={(price, cardPrice) => add(draft, price, cardPrice)}
          />
        )}
        {typing && <Button variant="outlined" label="Done typing" onPress={Keyboard.dismiss} />}
        {!draft && (
          <>
            <Text
              accessibilityLiveRegion="polite"
              style={{ minHeight: 20, fontSize: 14, color: problem ? colors.red : colors.ink }}
            >
              {problem || (busy ? 'Reading the label.' : message) || 'Fit one price label in the frame and hold still.'}
            </Text>
            {problem ? (
              <Button icon="refresh" label="Try again" onPress={() => scan(true)} />
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Scanning product"
                accessibilityHint="Scans by itself. Tap to scan now."
                accessibilityState={{ busy }}
                disabled={!ready || busy}
                onPress={() => scan(true)}
                style={styles.scanning}
              >
                <ActivityIndicator size="small" color={colors.white} />
                <Text style={styles.scanningText}>Scanning product</Text>
              </Pressable>
            )}
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

/** Where a view is on the screen, or null if that isn't known. */
const measure = (target: ComponentRef<typeof View> | null) =>
  new Promise<Rect | null>((resolve) => {
    if (!target) resolve(null);
    else target.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }));
  });

function DraftRow(props: {
  draft: Draft;
  /** How many others are waiting behind this one. */
  more: number;
  /** The same product the last time it was added. */
  last: KnownProduct | null;
  onChange: (next: Partial<Draft>) => void;
  onSkip: () => void;
  onAdd: (price: number, cardPrice: number | null) => void;
}) {
  const { draft, more, last } = props;
  const app = useApp();
  const price = parsePrice(draft.price);
  const cardPrice = parsePrice(draft.cardPrice);
  const cardPriceOk = !draft.cardPrice.trim() || (cardPrice !== null && price !== null && cardPrice < price);
  const pays = app.hasCard ? (cardPrice ?? price) : price;
  const budget = app.budget && pays ? budgetState(app.total + pays, app.budget) : null;
  const change = last && price !== null ? price - last.price : 0;
  return (
    <View style={styles.draft}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <Text style={[styles.panelTitle, { flex: 1 }]}>Check before adding</Text>
        {more > 0 && <Text style={{ fontSize: 13, color: colors.muted }}>{more} more to check</Text>}
      </View>
      {!!draft.note && <Text style={{ fontSize: 13, color: colors.muted }}>{draft.note}</Text>}
      <TextInput
        accessibilityLabel="Product name"
        placeholder="Product name"
        placeholderTextColor={colors.muted}
        value={draft.name}
        onChangeText={(name) => props.onChange({ name })}
        style={styles.input}
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <PriceField
          label="Price without card"
          value={draft.price}
          invalid={!!draft.price && price === null}
          onChange={(text) => props.onChange({ price: text })}
        />
        <PriceField
          label="Price with card"
          value={draft.cardPrice}
          placeholder="Same"
          invalid={!cardPriceOk}
          onChange={(text) => props.onChange({ cardPrice: text })}
        />
      </View>
      {Math.abs(change) >= 0.005 && (
        <Text style={{ fontSize: 13, color: colors.ink }}>
          {formatZar(Math.abs(change))} {change > 0 ? 'more' : 'less'} than last time
        </Text>
      )}
      {budget && budget.level !== 'ok' && (
        <Text
          accessibilityLiveRegion="polite"
          style={{ fontSize: 13, fontWeight: '700', color: budget.level === 'over' ? colors.red : colors.ink }}
        >
          {budget.level === 'over'
            ? `This puts you ${formatZar(-budget.left)} over your budget`
            : `This leaves ${formatZar(budget.left)} of your budget`}
        </Text>
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          variant="outlined"
          label="Skip"
          color={colors.muted}
          onPress={props.onSkip}
          style={{ flex: 1, minHeight: 44 }}
        />
        <Button
          label="Add to basket"
          disabled={price === null || !cardPriceOk || !draft.name.trim()}
          onPress={() => price !== null && props.onAdd(price, cardPrice)}
          style={{ flex: 2, minHeight: 44 }}
        />
      </View>
    </View>
  );
}

function PriceField(props: {
  label: string;
  value: string;
  placeholder?: string;
  invalid: boolean;
  onChange: (text: string) => void;
}) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ marginBottom: 4, fontSize: 12, color: colors.muted }}>{props.label}</Text>
      <View style={[styles.input, styles.priceBox, props.invalid && { borderColor: colors.red }]}>
        <Text style={{ fontSize: 16, color: colors.ink }}>R</Text>
        <TextInput
          accessibilityLabel={props.label}
          value={props.value}
          placeholder={props.placeholder}
          placeholderTextColor={colors.muted}
          onChangeText={props.onChange}
          keyboardType="decimal-pad"
          selectTextOnFocus
          style={{ flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, color: colors.ink }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', gap: 12, paddingHorizontal: 32, backgroundColor: '#000' },
  permissionTitle: { color: colors.white, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  permissionText: { color: '#D1D5DB', fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 12 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  round: { borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.55)' },
  pill: {
    flexShrink: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  frameArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: {
    width: '80%',
    aspectRatio: 1.4,
    maxHeight: '80%',
    borderRadius: 20,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  panel: {
    gap: 10,
    padding: 16,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.white,
  },
  panelTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  draft: { gap: 8, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 14,
    backgroundColor: colors.field,
  },
  scanning: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: colors.green,
  },
  scanningText: { fontSize: 16, fontWeight: '700', color: colors.white },
  input: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    fontSize: 16,
    color: colors.ink,
  },
  priceBox: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
