import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Field, Icon } from '../components/ui.tsx';
import { supabase } from '../services/supabase.ts';
import { colors } from '../theme.ts';

const validEmail = (email: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());

export function AuthScreen() {
  const insets = useSafeAreaInsets();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  const errors = {
    name: creating && !name.trim() ? 'Please enter your full name' : undefined,
    email: validEmail(email) ? undefined : 'Enter a valid email address',
    password: password.length < 6 ? 'Password must be at least 6 characters' : undefined,
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      Alert.alert(
        'Something went wrong',
        !message || /network|fetch/i.test(message)
          ? 'Please check your connection and try again.'
          : message,
      );
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    setSubmitted(true);
    if (errors.name || errors.email || errors.password) return;
    run(async () => {
      if (!creating) {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: name.trim() } },
      });
      if (error) throw error;
      if (!data.session) {
        Alert.alert('Check your email', 'Confirm your account from the email we sent, then log in.');
        setCreating(false);
      }
    });
  };

  const forgotPassword = () => {
    if (!validEmail(email)) {
      Alert.alert('Forgot password', 'Enter your email address first, then tap Forgot password.');
      return;
    }
    run(async () => {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) throw error;
      Alert.alert('Check your email', `Password reset link sent to ${email.trim()}.`);
    });
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.white }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
        <LinearGradient
          colors={[colors.greenDark, '#43A047']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, { paddingTop: insets.top + 28 }]}
        >
          <View style={styles.brand}>
            <View style={styles.logo}>
              <Icon name="shopping-basket" size={30} color={colors.green} />
            </View>
            <Text style={styles.brandText}>Smart Basket</Text>
          </View>
          <Text style={styles.title}>{creating ? 'Create your\naccount' : 'Welcome\nback'}</Text>
          <Text style={styles.subtitle}>
            {creating ? 'Shop smarter at Shoprite and SPAR.' : 'Log in to continue shopping smarter.'}
          </Text>
        </LinearGradient>

        <View style={[styles.form, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.switch}>
            {[false, true].map((option) => (
              <Pressable
                key={String(option)}
                accessibilityRole="tab"
                accessibilityState={{ selected: creating === option }}
                disabled={busy}
                onPress={() => {
                  setCreating(option);
                  setSubmitted(false);
                }}
                style={[styles.option, creating === option && { backgroundColor: colors.white }]}
              >
                <Text style={{ fontWeight: '700', color: creating === option ? colors.ink : colors.muted }}>
                  {option ? 'Sign up' : 'Log in'}
                </Text>
              </Pressable>
            ))}
          </View>

          {creating && (
            <Field
              label="Full name"
              icon="person-outline"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              textContentType="name"
              error={submitted ? errors.name : undefined}
            />
          )}
          <Field
            label="Email address"
            icon="alternate-email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="username"
            autoComplete="email"
            error={submitted ? errors.email : undefined}
          />
          <Field
            label="Password"
            icon="lock-outline"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            textContentType={creating ? 'newPassword' : 'password'}
            onSubmitEditing={submit}
            returnKeyType="done"
            error={submitted ? errors.password : undefined}
          />
          {!creating && (
            <Button
              variant="text"
              label="Forgot password?"
              disabled={busy}
              onPress={forgotPassword}
              style={{ alignSelf: 'flex-end', minHeight: 40, paddingHorizontal: 4 }}
            />
          )}
          <Button
            label={creating ? 'Create account' : 'Log in'}
            busy={busy}
            onPress={submit}
            style={{ marginTop: 10 }}
          />
          <Text style={styles.note}>
            {creating
              ? 'By creating an account you can save receipts and savings cards.'
              : 'Scan shelf labels and know your total before the till.'}
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 24, paddingBottom: 56 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  brandText: { color: colors.white, fontSize: 22, fontWeight: '800' },
  title: { marginTop: 28, color: colors.white, fontSize: 34, lineHeight: 40, fontWeight: '800' },
  subtitle: { marginTop: 10, color: colors.greenPale, fontSize: 15 },
  form: {
    flex: 1,
    marginTop: -28,
    padding: 24,
    backgroundColor: colors.white,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  switch: {
    flexDirection: 'row',
    padding: 4,
    marginBottom: 24,
    borderRadius: 16,
    backgroundColor: '#F0F1EE',
  },
  option: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  note: { marginTop: 24, textAlign: 'center', fontSize: 13, color: colors.muted },
});
