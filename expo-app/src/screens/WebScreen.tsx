import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Button, Header, Icon, IconButton } from '../components/ui.tsx';
import { useApp } from '../state.tsx';
import { colors } from '../theme.ts';

/** A store's official page, shown inside the app. */
export function WebScreen({ url, title }: { url: string; title: string }) {
  const { setPage } = useApp();
  const web = useRef<WebView<object>>(null);
  const current = useRef(url);
  const [loading, setLoading] = useState(true);
  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <Header
        title={title}
        subtitle={url.split('/')[2]}
        onBack={() => setPage(null)}
        right={
          <>
            <IconButton icon="refresh" label="Reload" color={colors.white} onPress={() => web.current?.reload()} />
            <IconButton
              icon="open-in-browser"
              label="Open in browser"
              color={colors.white}
              onPress={() => Linking.openURL(current.current)}
            />
          </>
        }
      />
      <View style={{ flex: 1 }}>
        <WebView
          ref={web}
          source={{ uri: url }}
          allowsBackForwardNavigationGestures
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onNavigationStateChange={(state) => {
            if (/^https?:/.test(state.url)) current.current = state.url;
          }}
          renderError={() => (
            <View style={[StyleSheet.absoluteFill, styles.error]}>
              <Icon name="wifi-off" size={56} />
              <Text style={{ marginVertical: 14, textAlign: 'center', color: colors.ink }}>
                Could not load the page. Check your connection.
              </Text>
              <Button label="Try again" onPress={() => web.current?.reload()} />
            </View>
          )}
        />
        {loading && <ActivityIndicator style={styles.spinner} color={colors.green} size="large" />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  error: { alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: colors.white },
  spinner: { position: 'absolute', top: 24, alignSelf: 'center' },
});
