import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Header } from '../components/ui.tsx';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

const sections = [
  {
    title: 'Kept on this phone',
    text: 'Your savings cards, basket, shopping list, budget, shops, till totals and last prices. Nobody else can see them, and they are lost if you delete the app.',
  },
  {
    title: 'Kept online in your account',
    text: 'Your name, email address and receipts, so that your spending history is there when you sign in again. Other shoppers cannot see them.',
  },
  {
    title: 'Label photos',
    text: "When you snap a label, the photo goes to the Smart Basket server and then to Google's Gemini service, which reads the price. The app does not keep the photo. Google may keep it and use it to improve its services, so avoid photographing people.",
  },
  {
    title: 'Location',
    text: 'Only used to show the area you are in. It is not saved to your account.',
  },
];

export function PrivacyScreen() {
  const { closePage, deleteAccount, user } = useApp();
  const insets = useSafeAreaInsets();
  const [deleting, setDeleting] = useState(false);

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
    } catch (error) {
      Alert.alert('Could not delete your account', error instanceof Error ? error.message : 'Please try again.');
      setDeleting(false);
    }
  };
  const confirm = () =>
    Alert.alert(
      'Delete your account?',
      `This permanently deletes ${user?.email ?? 'your account'}, all your receipts, and everything saved for it on this phone. It cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete everything', style: 'destructive', onPress: remove },
      ],
    );

  return (
    <View style={{ flex: 1 }}>
      <Header title="Your data" onBack={closePage} />
      <ScrollView contentContainerStyle={{ gap: 14, padding: 20, paddingBottom: insets.bottom + 24 }}>
        {sections.map(({ title, text }) => (
          <View key={title} style={styles.card}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.text}>{text}</Text>
          </View>
        ))}
        <Text style={styles.text}>
          To delete one receipt, open it from Spending and receipts.
        </Text>
        <Button
          variant="outlined"
          icon="delete-forever"
          label="Delete my account"
          color={colors.red}
          busy={deleting}
          onPress={confirm}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6, padding: 18, borderRadius: 18, backgroundColor: colors.white },
  title: { fontSize: 16, fontWeight: '800', color: colors.ink },
  text: { fontSize: 14, lineHeight: 21, color: colors.ink },
});
