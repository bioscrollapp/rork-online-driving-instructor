import createContextHook from "@nkzw/create-context-hook";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import {
  OAuthProvider,
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithCredential,
  revokeAccessToken,
  signInWithCredential,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from "firebase/auth";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import { getFirebaseAuth } from "@/lib/firebase";

/**
 * Optional sign-in, backed by Firebase Auth.
 * iOS uses native "Sign in with Apple"; web uses Firebase's Apple popup.
 * Learners can use the whole free app as guests.
 */

export type AuthUser = {
  id: string;
  email: string;
  name?: string;
  picture?: string;
  provider?: "google" | "apple";
};

export type AuthProvider_t = "google" | "apple";

const SESSION_COUNT_KEY = "todi.auth.sessionCount.v1";
const PROMPT_DISMISSED_KEY = "todi.auth.softPromptDismissed.v1";
const SOFT_PROMPT_THRESHOLD = 3;

function toAuthUser(u: FirebaseUser): AuthUser {
  const providerId = u.providerData[0]?.providerId;
  return {
    id: u.uid,
    email: u.email ?? "",
    name: u.displayName ?? undefined,
    picture: u.photoURL ?? undefined,
    provider:
      providerId === "apple.com"
        ? "apple"
        : providerId === "google.com"
          ? "google"
          : undefined,
  };
}

function randomNonce(): string {
  const bytes = Crypto.getRandomBytes(32);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Native Apple sign-in sheet; returns what Firebase needs. */
async function appleNativeCredential() {
  const rawNonce = randomNonce();
  const hashedNonce = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    rawNonce,
  );
  const apple = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
    nonce: hashedNonce,
  });
  if (!apple.identityToken) throw new Error("Apple didn't return a token.");
  const credential = new OAuthProvider("apple.com").credential({
    idToken: apple.identityToken,
    rawNonce,
  });
  const fullName = [apple.fullName?.givenName, apple.fullName?.familyName]
    .filter(Boolean)
    .join(" ");
  return { credential, authorizationCode: apple.authorizationCode, fullName };
}

function isCancel(e: unknown): boolean {
  const code = (e as { code?: string } | null)?.code ?? "";
  return code === "ERR_REQUEST_CANCELED" || code === "auth/popup-closed-by-user";
}

export const [AuthProvider, useAuth] = createContextHook(() => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionCount, setSessionCount] = useState<number>(0);
  const [promptDismissed, setPromptDismissed] = useState<boolean>(false);
  const [appleAvailable, setAppleAvailable] = useState<boolean>(
    Platform.OS === "web",
  );

  useEffect(() => {
    const auth = getFirebaseAuth();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u ? toAuthUser(u) : null);
      setIsLoading(false);
    });
    if (Platform.OS === "ios") {
      AppleAuthentication.isAvailableAsync()
        .then(setAppleAvailable)
        .catch(() => setAppleAvailable(false));
    }
    return unsub;
  }, []);

  // Count app launches for the gentle "sign in to back up" prompt.
  useEffect(() => {
    (async () => {
      try {
        const [countRaw, dismissedRaw] = await Promise.all([
          AsyncStorage.getItem(SESSION_COUNT_KEY),
          AsyncStorage.getItem(PROMPT_DISMISSED_KEY),
        ]);
        const parsed = countRaw ? parseInt(countRaw, 10) : 0;
        const next = (Number.isFinite(parsed) ? parsed : 0) + 1;
        setSessionCount(next);
        setPromptDismissed(dismissedRaw === "1");
        await AsyncStorage.setItem(SESSION_COUNT_KEY, String(next));
      } catch (e) {
        console.log("[Auth] session count failed", e);
      }
    })();
  }, []);

  const signIn = useCallback(
    async (provider: AuthProvider_t): Promise<boolean> => {
      setError(null);
      if (provider !== "apple") {
        setError("Google sign-in is coming soon. Please use Apple for now.");
        return false;
      }
      setIsSigningIn(true);
      try {
        const auth = getFirebaseAuth();
        if (Platform.OS === "web") {
          await signInWithPopup(auth, new OAuthProvider("apple.com"));
        } else {
          const { credential } = await appleNativeCredential();
          await signInWithCredential(auth, credential);
        }
        console.log("[Auth] signed in");
        return true;
      } catch (e) {
        if (isCancel(e)) return false;
        console.log("[Auth] signIn failed", e);
        setError(e instanceof Error ? e.message : "Sign in failed");
        return false;
      } finally {
        setIsSigningIn(false);
      }
    },
    [],
  );

  const signOut = useCallback(async () => {
    console.log("[Auth] signOut");
    await firebaseSignOut(getFirebaseAuth());
  }, []);

  /**
   * Permanently deletes the Firebase account. For Apple users this asks
   * Apple to confirm once more, then revokes the app's Apple token, as
   * Apple's App Store rules require.
   */
  const deleteAccount = useCallback(async () => {
    const auth = getFirebaseAuth();
    const current = auth.currentUser;
    if (!current) return;
    const isApple = current.providerData.some((p) => p.providerId === "apple.com");
    if (isApple && Platform.OS === "ios") {
      const { credential, authorizationCode } = await appleNativeCredential();
      await reauthenticateWithCredential(current, credential);
      if (authorizationCode) {
        await revokeAccessToken(auth, authorizationCode).catch((e) =>
          console.log("[Auth] apple token revoke failed", e),
        );
      }
    }
    await deleteUser(current);
    console.log("[Auth] account deleted");
  }, []);

  const dismissSoftPrompt = useCallback(() => {
    setPromptDismissed(true);
    AsyncStorage.setItem(PROMPT_DISMISSED_KEY, "1").catch(() => {});
  }, []);

  const resetSoftPrompt = useCallback(() => {
    setPromptDismissed(false);
    AsyncStorage.removeItem(PROMPT_DISMISSED_KEY).catch(() => {});
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const isGuest = user === null;
  const showSoftPrompt =
    isGuest && !promptDismissed && sessionCount >= SOFT_PROMPT_THRESHOLD;

  return useMemo(
    () => ({
      user,
      isGuest,
      isLoading,
      isSigningIn,
      error,
      sessionCount,
      showSoftPrompt,
      appleAvailable,
      googleAvailable: false,
      signIn,
      signOut,
      deleteAccount,
      dismissSoftPrompt,
      resetSoftPrompt,
      clearError,
    }),
    [
      user,
      isGuest,
      isLoading,
      isSigningIn,
      error,
      sessionCount,
      showSoftPrompt,
      appleAvailable,
      signIn,
      signOut,
      deleteAccount,
      dismissSoftPrompt,
      resetSoftPrompt,
      clearError,
    ],
  );
});
