# Building & releasing (no Rork)

The app is plain Expo. Builds run on Expo's cloud (EAS), so you don't need a Mac.

## One-time setup

1. **Expo account** — sign up free at expo.dev.
2. **Firebase console** — [console.firebase.google.com](https://console.firebase.google.com),
   project `the-online-driving-instructor`:
   - **Apple sign-in:** Build → Authentication (click *Get started* if shown) →
     **Sign-in method** tab → **Add new provider** → **Apple** → switch
     **Enable** on → **Save**. Leave the other boxes empty (only needed for
     Android/web).
   - **Database rules:** Build → Firestore Database → **Rules** tab → delete
     everything, paste the contents of `expo/firestore.rules` → **Publish**.
     This makes sure each learner can only see and delete their own data.
3. **Apple Developer** (once you're back in):
   - Identifiers → the App ID `com.onlinedrivinginstructor.app` gets the
     **Sign in with Apple** capability (EAS can create this for you on first build).
   - App Store Connect → new app with that bundle ID.
   - In-App Purchases → Non-Consumable, product ID `odi_premium_lifetime`, £3.99.
4. **RevenueCat** — already set up (App Store app, `odi_premium_lifetime`,
   entitlement, lifetime offering; key is in `expo/eas.json`). Still needed once
   you're in App Store Connect: upload the In-App Purchase key (.p8) to the
   RevenueCat app's settings.

## Commands (run inside `expo/`)

```bash
npm install -g eas-cli
eas login
eas build --platform ios --profile production
eas submit --platform ios --latest
```

For testing on your phone before release, build the `development` profile
(`eas build --platform ios --profile development`) and install it from the link
EAS gives you.
