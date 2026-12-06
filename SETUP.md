# Building & releasing (no Rork)

The app is plain Expo. Builds run on Expo's cloud (EAS), so you don't need a Mac.

## One-time setup

1. **Expo account** — sign up free at expo.dev.
2. **Firebase console** (project `the-online-driving-instructor`):
   - Authentication → Sign-in method → enable **Apple**.
   - Firestore Database → Rules → paste `expo/firestore.rules` → Publish.
3. **Apple Developer** (once you're back in):
   - Identifiers → the App ID `com.onlinedrivinginstructor.app` gets the
     **Sign in with Apple** capability (EAS can create this for you on first build).
   - App Store Connect → new app with that bundle ID.
   - In-App Purchases → Non-Consumable, product ID `odi_premium_lifetime`, £3.99.
4. **RevenueCat** — Claude can add the App Store app and product via the
   connector. Put the `appl_…` public key into `expo/eas.json`
   (`EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`).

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
