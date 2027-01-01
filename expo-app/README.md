# Smart Basket for Expo Go

A React Native version of Smart Basket that runs in Expo Go on an iPhone. It
uses the same Supabase accounts, receipts table and image-analysis server as
the Flutter app in the folder above.

## Run it on your phone

You need Node.js 22.13 or newer (22, 24 or 26) and the current Expo Go from the
App Store. This project uses Expo SDK 58, the version that Expo Go supports.

```sh
cd expo-app
npm install
npx expo start
```

Keep the phone and computer on the same Wi-Fi, then scan the QR code with the
iPhone Camera app. If the phone can't connect, run `npx expo start --tunnel`.

## Differences from the Flutter app

- Scanned products are shown for checking, and can be corrected, before they
  are added to the basket.
- The basket is kept on the phone if the app closes.
- Labels with a savings-card price, such as "SAVE R5", give both prices. The
  total uses the card price only when that store's card is saved in the app.
- "Your spending" shows trends, usual buys, price changes and past slips from
  the saved receipts.
- There is no Face ID button, because Expo Go doesn't support Face ID.
- There is no on-device text recognition. Labels are read by the server.

## Settings

These are optional and can go in `expo-app/.env.local`. They end up inside the
app, so never put a secret in them.

- `EXPO_PUBLIC_ANALYSIS_URL`: the image-analysis `/analyze` address
- `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

## Checks

```sh
npm run typecheck
npm test
```
