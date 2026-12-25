import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { categoryIcon } from "@/constants/Categories";
import { money, showDate } from "@/lib/format";

export default function TransactionRow({ item, onPress, onDelete }) {
  const income = item.type === "income";
  return (
    <View style={styles.card}>
      <Pressable
        style={styles.main}
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityHint={onPress ? "Opens this transaction for editing" : undefined}
      >
        <View style={styles.icon}>
          <Text style={{ fontSize: 20 }}>{categoryIcon(item.category, item.type)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title} numberOfLines={1}>{item.category}</Text>
          <Text style={styles.sub} numberOfLines={1}>
            {showDate(item.date)}
            {item.description ? `, ${item.description}` : ""}
          </Text>
        </View>
        <Text style={[styles.amount, income && { color: "#4ade80" }]}>
          {income ? "+" : "-"}{money(item.amount)}
        </Text>
      </Pressable>
      {onDelete && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.category}`} onPress={onDelete} hitSlop={12}>
          <Feather name="trash-2" size={18} color="#a0a0b0" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#1a1a2e",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
  },
  main: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#2a2a3e",
    justifyContent: "center",
    alignItems: "center",
  },
  title: { color: "#fff", fontSize: 16, fontWeight: "600" },
  sub: { color: "#a0a0b0", fontSize: 13, marginTop: 2 },
  amount: { color: "#ff6b7a", fontSize: 15, fontWeight: "bold" },
});
