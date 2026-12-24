import { Alert, Platform } from "react-native";

// Alert.alert does nothing in a browser, so the web version asks there instead
export function confirm(title, message, action, onConfirm) {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: action, style: "destructive", onPress: onConfirm },
  ]);
}
