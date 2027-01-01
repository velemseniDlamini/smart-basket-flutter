import { CameraView, useCameraPermissions, type BarcodeScanningResult, type BarcodeType } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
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
import { budgetState } from '../lib/budget.ts';
import { cropToFrame, type Rect, type Size } from '../lib/crop.ts';
import type { KnownProduct } from '../lib/known.ts';
import { formatDate } from '../lib/receipt.ts';
import { analyzeImage } from '../services/vision.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

const PHOTO_WIDTH = 1280;
const CROPPED_WIDTH = 1024;
/** The analysis server allows ten reads a minute, so only a few wait at once. */
const MAX_READING = 2;
const MAX_PENDING = 6;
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
};
/** A photo of a label on its way through the reader. */
type Read = {
  id: number;
  image: string;
  barcode?: string;
  status: 'waiting' | 'reading' | 'failed';
  error?: string;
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
  const nextId = useRef(0);
  /** When each barcode was last in view. */
  const barcodes = useRef(new Map<string, number>());
  const [ready, setReady] = useState(false);
  const [snapping, setSnapping] = useState(false);
  /** The keyboard is open. */
  const [typing, setTyping] = useState(false);
  const [reads, setReads] = useState<Read[]>([]);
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

  const freshBarcodes = () =>
    [...barcodes.current].filter(([, at]) => Date.now() - at < BARCODE_FRESH_MS).map(([code]) => code);
  /** The barcode in view. With two labels it isn't clear which one is meant. */
  const currentBarcode = () => {
    const seen = freshBarcodes();
    return seen.length === 1 ? seen[0] : undefined;
  };

  const addDraft = (draft: Omit<Draft, 'id'>) =>
    setDrafts((all) => [...all, { ...draft, id: nextId.current++ }]);

  /** Takes a photo and queues it, so the shopper can go on to the next label. */
  const snap = async () => {
    if (snapping || !camera.current) return;
    setSnapping(true);
    setProblem('');
    setMessage('');
    const code = currentBarcode();
    try {
      const inside = await measure(frame.current);
      const photo = await camera.current.takePictureAsync({ quality: 0.8, shutterSound: false });
      const crop = cropToFrame(photo, view.current, inside);
      const context = ImageManipulator.manipulate(photo.uri);
      if (crop) context.crop(crop);
      const width = crop ? CROPPED_WIDTH : PHOTO_WIDTH;
      if ((crop?.width ?? photo.width) > width) context.resize({ width });
      const image = await (
        await context.renderAsync()
      ).saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG });
      setReads((all) => [
        ...all,
        { id: nextId.current++, image: image.base64 ?? '', barcode: code, status: 'waiting' },
      ]);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not take the photo.');
    } finally {
      setSnapping(false);
    }
  };

  const read = useCallback(async ({ id, image, barcode: code }: Read) => {
    const { signal } = closing.current;
    try {
      const { products, unclearSaving } = await analyzeImage(image, signal);
      if (signal.aborted) return;
      if (!products.length) throw new Error('No price found. Move closer and snap it again.');
      const note = unclearSaving
        ? 'There is a saving in this photo, but more than one label. Type the card price, or snap that label on its own.'
        : undefined;
      setReads((all) => all.filter((other) => other.id !== id));
      setDrafts((all) => [
        ...all,
        ...products.map((product) => ({
          id: nextId.current++,
          name: product.name,
          price: product.price.toFixed(2),
          cardPrice: product.cardPrice?.toFixed(2) ?? '',
          // With several labels in the photo it isn't clear whose barcode it was.
          barcode: products.length === 1 ? code : undefined,
          note,
        })),
      ]);
    } catch (reason) {
      if (signal.aborted) return;
      const error = reason instanceof Error ? reason.message : 'Could not read the label.';
      setReads((all) =>
        all.map((other) => (other.id === id ? { ...other, status: 'failed', error } : other)),
      );
    }
  }, []);

  // Starts the next waiting photo whenever fewer than two are being read.
  useEffect(() => {
    const next = reads.find((item) => item.status === 'waiting');
    if (!next || reads.filter((item) => item.status === 'reading').length >= MAX_READING) return;
    setReads((all) =>
      all.map((item) => (item.id === next.id ? { ...item, status: 'reading' } : item)),
    );
    read(next);
  }, [reads, read]);

  const onBarcode = ({ data }: BarcodeScanningResult) => {
    const isNew = !freshBarcodes().includes(data);
    barcodes.current.set(data, Date.now());
    if (!isNew) return;
    const product = app.knownProduct(data);
    if (product) setKnown({ ...product, code: data });
  };

  const overBudget = !!app.budget && budgetState(app.total, app.budget).level === 'over';
  const pending = reads.filter((item) => item.status !== 'failed').length;
  const failed = reads.find((item) => item.status === 'failed');
  const draft = drafts[0];
  const unfinished = drafts.length + reads.length;

  const close = useCallback(() => {
    if (!unfinished) {
      app.setPage(null);
      return;
    }
    Alert.alert('Close the scanner?', 'Some labels have not been added to your basket yet.', [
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
  const dismiss = (id: number) => setDrafts((all) => all.filter((other) => other.id !== id));
  const dropRead = (id: number) => setReads((all) => all.filter((other) => other.id !== id));

  const add = (item: Draft, price: number, cardPrice: number | null) => {
    const name = item.name.trim();
    app.addProduct(name, price, cardPrice);
    if (item.barcode) app.rememberProduct(item.barcode, name, price, cardPrice);
    dismiss(item.id);
    setMessage(`Added ${name}`);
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
        {known && !draft && (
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
                  note: 'This is the last price you added. Check that the label still says the same.',
                });
                setKnown(null);
              }}
              style={{ minHeight: 44 }}
            />
          </View>
        )}
        {failed && (
          <View style={styles.notice}>
            <Text accessibilityLiveRegion="polite" style={{ flex: 1, fontSize: 13, color: colors.red }}>
              {failed.error}
            </Text>
            <Button
              variant="text"
              label="Try again"
              onPress={() =>
                setReads((all) =>
                  all.map((item) => (item.id === failed.id ? { ...item, status: 'waiting' } : item)),
                )
              }
              style={styles.small}
            />
            <IconButton icon="close" label="Dismiss" color={colors.muted} onPress={() => dropRead(failed.id)} />
          </View>
        )}
        {draft && (
          <DraftRow
            key={draft.id}
            draft={draft}
            more={drafts.length - 1}
            last={draft.barcode ? app.knownProduct(draft.barcode) : null}
            onChange={(next) => change(draft.id, next)}
            onSkip={() => dismiss(draft.id)}
            onAdd={(price, cardPrice) => add(draft, price, cardPrice)}
          />
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 24 }}>
          {pending > 0 && <ActivityIndicator size="small" color={colors.green} />}
          <Text
            accessibilityLiveRegion="polite"
            style={{ flex: 1, fontSize: 14, color: problem ? colors.red : colors.ink }}
          >
            {problem ||
              (pending
                ? `Reading ${pending} ${pending === 1 ? 'label' : 'labels'}. You can snap the next one.`
                : message || 'Fit one price label in the frame and snap it.')}
          </Text>
        </View>
        {/* The keyboard squeezes the frame, so a photo taken now would cut the label off. */}
        {typing && <Button variant="outlined" label="Done typing" onPress={Keyboard.dismiss} />}
        <View style={{ flexDirection: 'row', gap: 10, display: typing ? 'none' : 'flex' }}>
          <Button
            variant="outlined"
            icon="edit"
            label="Type"
            onPress={() => addDraft({ name: '', price: '', cardPrice: '', barcode: currentBarcode() })}
            disabled={draft?.name === '' && draft.price === ''}
          />
          <Button
            icon="photo-camera"
            label="Snap label"
            busy={snapping}
            disabled={!ready || reads.length >= MAX_PENDING}
            onPress={snap}
            style={{ flex: 1 }}
          />
        </View>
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
  small: { minHeight: 44, paddingHorizontal: 8 },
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
