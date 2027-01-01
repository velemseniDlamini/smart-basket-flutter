import { CameraView, useCameraPermissions } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton } from '../components/ui.tsx';
import { formatZar, parsePrice } from '../lib/basket.ts';
import { analyzeImage } from '../services/vision.ts';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

const AUTO_SCAN_MS = 7000;
const PHOTO_WIDTH = 1280;

/** A product read from a label, waiting for the shopper to check it. */
type Draft = { id: number; name: string; price: string; cardPrice: string };

export function ScannerScreen() {
  const app = useApp();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const request = useRef<AbortController | null>(null);
  const handled = useRef(new Set<string>());
  const nextId = useRef(0);
  const [ready, setReady] = useState(false);
  const [reading, setReading] = useState(false);
  const [foreground, setForeground] = useState(true);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => {
      subscription.remove();
      request.current?.abort();
    };
  }, []);

  const scan = useCallback(async (manual: boolean) => {
    if (request.current || !camera.current) return;
    const controller = new AbortController();
    request.current = controller;
    setReading(true);
    setFailed(false);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.8, shutterSound: false });
      const context = ImageManipulator.manipulate(photo.uri);
      if (photo.width > PHOTO_WIDTH) context.resize({ width: PHOTO_WIDTH });
      const image = await (
        await context.renderAsync()
      ).saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG });
      if (controller.signal.aborted) return;
      const result = await analyzeImage(image.base64 ?? '', controller.signal);
      if (controller.signal.aborted) return;
      // Automatic reads skip labels already added or skipped, so a label left
      // in view doesn't keep coming back. Tapping the button reads it again.
      const found = result.products.filter(
        (product) => manual || !handled.current.has(product.name.toLowerCase()),
      );
      setDrafts(
        found.map((p) => ({
          id: nextId.current++,
          name: p.name,
          price: p.price.toFixed(2),
          cardPrice: p.cardPrice?.toFixed(2) ?? '',
        })),
      );
      setMessage(
        found.length
          ? result.unclearSaving
            ? 'There is a saving in this photo, but more than one label. Type the card price, or scan that label on its own.'
            : ''
          : result.products.length
            ? 'Already handled. Move to the next label, or tap to read it again.'
            : 'No price found. Move closer and hold the label steady.',
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Could not read the label.');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setReading(false);
    }
  }, []);

  // Reads on its own while there is nothing to check. A failure stops it until
  // the shopper taps the button, so a broken connection isn't retried forever.
  const auto = ready && foreground && !reading && !failed && !drafts.length;
  const firstRead = useRef(true);
  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => scan(false), firstRead.current ? 1500 : AUTO_SCAN_MS);
    firstRead.current = false;
    return () => clearTimeout(timer);
  }, [auto, scan]);

  const close = () => app.setPage(null);
  const change = (id: number, next: Partial<Draft>) =>
    setDrafts((all) => all.map((draft) => (draft.id === id ? { ...draft, ...next } : draft)));
  const dismiss = (draft: Draft, original: string) => {
    handled.current.add(original.toLowerCase());
    setDrafts((all) => all.filter((other) => other.id !== draft.id));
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
        onCameraReady={() => setReady(true)}
        onMountError={({ message: reason }) => {
          setFailed(true);
          setMessage(`The camera could not start. ${reason}`);
        }}
      />
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <IconButton icon="close" label="Close scanner" color={colors.white} onPress={close} style={styles.round} />
        <View style={styles.pill}>
          <Text style={{ color: colors.white, fontWeight: '700' }}>
            Basket: {app.itemCount} · {formatZar(app.total)}
          </Text>
        </View>
      </View>
      <View style={styles.frameArea} pointerEvents="none">
        {!drafts.length && <View style={styles.frame} />}
      </View>

      <View style={[styles.panel, { paddingBottom: insets.bottom + 14 }]}>
        {drafts.length > 0 ? (
          <>
            <Text style={styles.panelTitle}>Check the label before adding</Text>
            {!!message && <Text style={{ fontSize: 13, color: colors.muted }}>{message}</Text>}
            <ScrollView style={{ maxHeight: 290 }} keyboardShouldPersistTaps="handled">
              {drafts.map((draft) => (
                <DraftRow
                  key={draft.id}
                  draft={draft}
                  onChange={(next) => change(draft.id, next)}
                  onSkip={(original) => dismiss(draft, original)}
                  onAdd={(original, price, cardPrice) => {
                    app.addProduct(draft.name.trim(), price, cardPrice);
                    dismiss(draft, original);
                    setMessage(`Added ${draft.name.trim()}`);
                  }}
                />
              ))}
            </ScrollView>
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
              {reading && <ActivityIndicator color={colors.green} />}
              <Text
                accessibilityLiveRegion="polite"
                style={{ flex: 1, fontSize: 14, color: failed ? colors.red : colors.ink }}
              >
                {reading
                  ? 'Reading the label... The first read can take up to a minute.'
                  : message || 'Point the camera at a price label. It reads on its own.'}
              </Text>
            </View>
            <Button
              icon="document-scanner"
              label={failed ? 'Try again' : 'Read price label'}
              disabled={!ready || reading}
              onPress={() => scan(true)}
            />
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function DraftRow(props: {
  draft: Draft;
  onChange: (next: Partial<Draft>) => void;
  onSkip: (original: string) => void;
  onAdd: (original: string, price: number, cardPrice: number | null) => void;
}) {
  const { draft } = props;
  // The name as read, so edits don't make the same label look new.
  const [original] = useState(draft.name);
  const price = parsePrice(draft.price);
  const cardPrice = parsePrice(draft.cardPrice);
  const cardPriceOk = !draft.cardPrice.trim() || (cardPrice !== null && price !== null && cardPrice < price);
  return (
    <View style={styles.draft}>
      <TextInput
        accessibilityLabel="Product name"
        value={draft.name}
        onChangeText={(name) => props.onChange({ name })}
        style={styles.input}
      />
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        <PriceField
          label="Price without card"
          value={draft.price}
          invalid={price === null}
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
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        <Button
          variant="outlined"
          label="Skip"
          color={colors.muted}
          onPress={() => props.onSkip(original)}
          style={{ flex: 1, minHeight: 44 }}
        />
        <Button
          label="Add to basket"
          disabled={price === null || !cardPriceOk || !draft.name.trim()}
          onPress={() => price !== null && props.onAdd(original, price, cardPrice)}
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
  draft: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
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
