import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

// Public values, the same ones the Flutter app ships with. Row-level security
// protects the data; a service-role key must never be put here.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://cabzkhiacviyhdcnzygs.supabase.co';
const publishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_1UXsfNITpx2H3hg9Oq0muA_T5C8LBju';

export const supabase = createClient(url, publishableKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Timers stop while the app is in the background, so refresh only when open.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
