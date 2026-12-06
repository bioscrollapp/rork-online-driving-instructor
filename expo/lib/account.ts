import AsyncStorage from "@react-native-async-storage/async-storage";
import { collection, deleteDoc, getDocs, getDb } from "@/lib/firebase";

/**
 * Deletes everything we hold for a learner:
 * - cloud data in Firebase (mock test results) when signed in
 * - all on-device data (progress, XP, streak, revision list, settings)
 *
 * The caller signs the user out afterwards.
 */
export async function deleteAllUserData(userId: string | null): Promise<void> {
  if (userId) {
    const db = getDb();
    const snap = await getDocs(collection(db, "users", userId, "mockResults"));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    console.log("[Account] deleted cloud docs", snap.size);
  }
  const keys = await AsyncStorage.getAllKeys();
  const ours = keys.filter((k) => k.startsWith("todi."));
  if (ours.length) await AsyncStorage.multiRemove(ours);
  console.log("[Account] cleared local keys", ours.length);
}
