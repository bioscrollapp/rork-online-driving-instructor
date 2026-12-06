import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import {
  getAuth,
  initializeAuth,
  type Auth,
  type Persistence,
} from "firebase/auth";
import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import {
  initializeFirestore,
  getFirestore,
  collection,
  doc,
  setDoc,
  getDocs,
  deleteDoc,
  query,
  orderBy,
  limit,
  type Firestore,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCAukFqDdRnDcMt0XJ6YzAB74CUlN4H810",
  authDomain: "the-online-driving-instructor.firebaseapp.com",
  projectId: "the-online-driving-instructor",
  storageBucket: "the-online-driving-instructor.firebasestorage.app",
  messagingSenderId: "758973359641",
  appId: "1:758973359641:web:189d23b189bc2f1d566c88",
  measurementId: "G-SMBZCJPDN9",
};

let app: FirebaseApp | null = null;
let db: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (app) return app;
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  return app;
}

export function getDb(): Firestore {
  if (db) return db;
  const a = getFirebaseApp();
  try {
    db = initializeFirestore(a, {
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    db = getFirestore(a);
  }
  return db;
}

export {
  collection,
  doc,
  setDoc,
  getDocs,
  deleteDoc,
  query,
  orderBy,
  limit,
};

// ---------- Auth ----------
let auth: Auth | null = null;

/**
 * Firebase Auth with sessions kept in AsyncStorage on native, so learners
 * stay signed in between launches.
 */
export function getFirebaseAuth(): Auth {
  if (auth) return auth;
  const a = getFirebaseApp();
  if (Platform.OS === "web") {
    auth = getAuth(a);
    return auth;
  }
  try {
    // The React Native build of firebase/auth exports this; the default
    // TypeScript types don't include it, hence the require.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getReactNativePersistence } = require("firebase/auth") as {
      getReactNativePersistence: (storage: typeof AsyncStorage) => Persistence;
    };
    auth = initializeAuth(a, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch {
    auth = getAuth(a);
  }
  return auth;
}
