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
- It is independent of the shops: no shop logos, and no prices or photos from
  their websites. The Products page is a shopping list instead.
- The scanner takes the photo by itself when the phone is held still on a label.
  It waits while you check a product, and doesn't read the same label twice. A
  product added before is offered again when its barcode is in view, with the
  last price.
- The basket is kept on the phone if the app closes.
- Labels with a savings-card price, such as "SAVE R5", give both prices. The
  total uses the card price only when that store's card is saved in the app.
- "Your spending" shows trends, usual buys, price changes and past slips from
  the saved receipts.
- A calculator opens over the Home, List, Basket and scanner screens, and can
  use the basket total.
- A budget for a trip shows what is left and warns near the limit.
- After paying, you can type the till total to see if you were charged more.
- You can add any shop, such as a local butchery.
- You can delete a receipt or your whole account. Run
  [`supabase/schema.sql`](../supabase/schema.sql) again to allow it; that is
  safe to repeat and keeps the receipts you have.
- There is no Face ID button, because Expo Go doesn't support Face ID.
- There is no on-device text recognition. Labels are read by the server.

## Settings

These are optional and can go in `expo-app/.env.local`. They end up inside the
app, so never put a secret in them.

- `EXPO_PUBLIC_ANALYSIS_URL`: the image-analysis `/analyze` address
- `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

## Going back to an earlier version

The version with shop logos and website prices is commit `eb72c8d`. To try it on
your phone without changing anything on GitHub:

```sh
git checkout eb72c8d   # git checkout main brings you back to the latest
npx expo start
```

To undo a change for good, open its merged pull request on GitHub and press
**Revert**. If it changed `server/`, deploy the latest commit on Render after that.

## Checks

```sh
npm run typecheck
npm test
```
