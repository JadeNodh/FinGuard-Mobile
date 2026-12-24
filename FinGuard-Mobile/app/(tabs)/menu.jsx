import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/contexts/AuthContext";
import { confirm } from "@/lib/confirm";

export default function Menu() {
  const { user, signOut } = useAuth();
  const name = user?.full_name || user?.username || "User";

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.headerCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.email}>{user?.email}</Text>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => confirm("Log out", "Are you sure you want to log out?", "Log out", signOut)}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
      >
        <Feather name="log-out" size={18} color="#ef4444" />
        <Text style={styles.logout}>Log out</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f0f23", paddingHorizontal: 16 },
  headerCard: {
    marginVertical: 16,
    backgroundColor: "#1a1a2e",
    borderRadius: 18,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#4ade80",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#0f0f23", fontSize: 22, fontWeight: "800" },
  name: { color: "#fff", fontSize: 18, fontWeight: "700" },
  email: { color: "#a0a0b0", marginTop: 2 },
  row: {
    backgroundColor: "#1a1a2e",
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  logout: { color: "#ef4444", fontSize: 16, fontWeight: "600" },
});
