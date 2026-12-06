import AsyncStorage from "@react-native-async-storage/async-storage";
import { collection, deleteDoc, getDocs, getDb } from "@/lib/firebase";

/** Deletes the learner's backed-up data in Firebase (mock test results). */
export async function deleteCloudData(userId: string): Promise<void> {
  const db = getDb();
  const snap = await getDocs(collection(db, "users", userId, "mockResults"));
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  console.log("[Account] deleted cloud docs", snap.size);
}

/** Erases all on-device data: progress, XP, streak, revision list, settings. */
export async function clearLocalData(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const ours = keys.filter((k) => k.startsWith("todi."));
  if (ours.length) await AsyncStorage.multiRemove(ours);
  console.log("[Account] cleared local keys", ours.length);
}
