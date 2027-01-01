import { Alert, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon } from '../components/ui.tsx';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

/** Asked once, right after signing in. */
export function LocationScreen() {
  const insets = useSafeAreaInsets();
  const { name, locating, requestLocation, skipLocation } = useApp();

  const allow = async () => {
    const { status } = await requestLocation();
    if (status === 'granted') return;
    Alert.alert(
      status === 'off' ? 'Location services are turned off' : 'Location was not allowed',
      'You can turn it on later from Profile.',
    );
  };

  return (
    <View
      style={{
        flex: 1,
        paddingHorizontal: 28,
        paddingTop: insets.top,
        paddingBottom: insets.bottom + 16,
        backgroundColor: colors.white,
      }}
    >
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: 180,
            height: 180,
            borderRadius: 90,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.greenPale,
          }}
        >
          <Icon name="location-on" size={84} color={colors.green} />
        </View>
        <Text style={{ marginTop: 32, fontSize: 15, fontWeight: '600', color: colors.muted }}>
          Welcome, {name}!
        </Text>
        <Text style={{ marginTop: 8, fontSize: 28, fontWeight: '800', color: colors.ink, textAlign: 'center' }}>
          Show where you shop
        </Text>
        <Text
          style={{ marginTop: 12, fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: 'center' }}
        >
          Smart Basket uses your current location to show the area you are shopping in.
        </Text>
      </View>
      <Button
        icon="my-location"
        label={locating ? 'Detecting location...' : 'Allow location access'}
        busy={locating}
        onPress={allow}
      />
      <Button variant="text" label="Not now" disabled={locating} onPress={skipLocation} />
    </View>
  );
}
