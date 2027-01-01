import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme.ts';

export type IconName = ComponentProps<typeof MaterialIcons>['name'];

export function Icon(props: { name: IconName; size?: number; color?: string }) {
  return <MaterialIcons name={props.name} size={props.size ?? 24} color={props.color ?? colors.ink} />;
}

export function Button(props: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: 'filled' | 'outlined' | 'text';
  color?: string;
  textColor?: string;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { variant = 'filled', color = colors.green } = props;
  const disabled = props.disabled || props.busy;
  const foreground = props.textColor ?? (variant === 'filled' ? colors.white : color);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled, busy: props.busy }}
      disabled={disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'filled' && { backgroundColor: color },
        variant === 'outlined' && { borderWidth: 1, borderColor: color },
        { opacity: disabled ? 0.55 : pressed ? 0.8 : 1 },
        props.style,
      ]}
    >
      {props.busy ? (
        <ActivityIndicator size="small" color={foreground} />
      ) : (
        props.icon && <Icon name={props.icon} size={20} color={foreground} />
      )}
      <Text style={[styles.buttonText, { color: foreground }]}>{props.label}</Text>
    </Pressable>
  );
}

export function IconButton(props: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.6 : 1 }, props.style]}
    >
      <Icon name={props.icon} color={props.color} size={props.size} />
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string; icon: IconName; error?: string }) {
  const { label, icon, error, secureTextEntry, ...input } = props;
  const [hidden, setHidden] = useState(true);
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={[styles.field, !!error && { borderColor: colors.red }]}>
        <Icon name={icon} size={22} color={colors.muted} />
        <TextInput
          accessibilityLabel={label}
          placeholder={label}
          placeholderTextColor={colors.muted}
          style={styles.input}
          secureTextEntry={secureTextEntry && hidden}
          {...input}
        />
        {secureTextEntry && (
          <IconButton
            icon={hidden ? 'visibility' : 'visibility-off'}
            label={hidden ? 'Show password' : 'Hide password'}
            color={colors.muted}
            onPress={() => setHidden(!hidden)}
          />
        )}
      </View>
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

export function Header(props: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
      {props.onBack && (
        <IconButton
          icon="arrow-back"
          label={props.backLabel ?? 'Back'}
          color={colors.white}
          onPress={props.onBack}
        />
      )}
      <View style={{ flex: 1, paddingLeft: props.onBack ? 4 : 12 }}>
        <Text numberOfLines={1} style={styles.headerTitle}>
          {props.title}
        </Text>
        {props.subtitle && <Text style={styles.headerSubtitle}>{props.subtitle}</Text>}
      </View>
      {props.right}
    </View>
  );
}

export function SectionTitle(props: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {props.title}
      </Text>
      {props.action && (
        <Pressable accessibilityRole="button" hitSlop={10} onPress={props.onAction}>
          <Text style={styles.sectionAction}>{props.action}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** A panel that slides up from the bottom and stays above the keyboard. */
export function Sheet(props: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1, justifyContent: 'flex-end' }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={[StyleSheet.absoluteFill, styles.scrim]}
          onPress={props.onClose}
        />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.handle} />
          {props.children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    paddingHorizontal: 20,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonText: { fontSize: 16, fontWeight: '700' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 14,
    backgroundColor: colors.field,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.field,
  },
  input: { flex: 1, minHeight: 50, paddingHorizontal: 12, fontSize: 16, color: colors.ink },
  error: { color: colors.red, fontSize: 13, marginTop: 4, marginLeft: 14 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingBottom: 8,
    paddingHorizontal: 8,
    backgroundColor: colors.green,
  },
  headerTitle: { color: colors.white, fontSize: 19, fontWeight: '700' },
  headerSubtitle: { color: colors.greenPale, fontSize: 12 },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  sectionAction: { fontSize: 14, fontWeight: '700', color: colors.green },
  scrim: { backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 12,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 18,
    backgroundColor: '#D1D5DB',
  },
});
