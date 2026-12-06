import * as WebBrowser from "expo-web-browser";
import { Alert, Linking } from "react-native";
import { SUPPORT_EMAIL } from "@/constants/links";

/** Open a web page in an in-app browser sheet. */
export async function openLink(url: string): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(url);
  } catch (e) {
    console.log("[Links] in-app browser failed, falling back", e);
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert("Couldn't open link", url);
    }
  }
}

export async function emailSupport(subject: string, body = ""): Promise<void> {
  const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
    subject,
  )}&body=${encodeURIComponent(body)}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert("Email us", `Please email ${SUPPORT_EMAIL}`);
  }
}
