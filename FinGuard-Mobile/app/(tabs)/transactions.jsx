import React, { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import TransactionRow from "@/components/TransactionRow";
import { useAuth } from "@/contexts/AuthContext";
import { useLoad } from "@/hooks/useLoad";
import { deleteTransaction, getTransactions } from "@/lib/api";
import { confirm } from "@/lib/confirm";
import { money, showDate } from "@/lib/format";

const PAGE = 100;

export default function Transactions() {
  const router = useRouter();
  const { token } = useAuth();
  const [limit, setLimit] = useState(PAGE);
  const { data, error, loading, reload } = useLoad(useCallback(() => getTransactions(token, limit), [token, limit]));
  const mayHaveMore = data?.length === limit;
  const [deleteError, setDeleteError] = useState("");

  const askToDelete = (t) =>
    confirm("Delete transaction", `${t.category}, ${money(t.amount)} on ${showDate(t.date)}`, "Delete", async () => {
      try {
        await deleteTransaction(token, t.id);
        setDeleteError("");
      } catch (e) {
        setDeleteError(e.message);
      }
      reload();
    });

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Text style={styles.title} accessibilityRole="header">Transactions</Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" style={[styles.btn, { backgroundColor: "#10b981" }]} onPress={() => router.push("/(app)/add-income")}>
          <Text style={styles.btnText}>Add Income</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={[styles.btn, { backgroundColor: "#ef4444" }]} onPress={() => router.push("/(app)/add-expense")}>
          <Text style={styles.btnText}>Add Expense</Text>
        </Pressable>
      </View>
      {!!(deleteError || error) && <Text style={styles.error}>{deleteError || error}</Text>}
      <FlatList
        data={data ?? []}
        keyExtractor={(t) => String(t.id)}
        renderItem={({ item }) => (
          <TransactionRow
            item={item}
            onPress={() => router.push({ pathname: "/(app)/edit-transaction", params: { id: item.id } })}
            onDelete={() => askToDelete(item)}
          />
        )}
        onEndReached={() => mayHaveMore && setLimit(limit + PAGE)}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} tintColor="#4ade80" />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          error ? null : <Text style={styles.empty}>{data ? "Nothing here yet. Add your first income or expense." : "Loading..."}</Text>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f0f23", paddingHorizontal: 16 },
  title: { color: "#fff", fontSize: 24, fontWeight: "800", marginTop: 12 },
  actions: { flexDirection: "row", gap: 10, marginVertical: 14 },
  btn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: "center" },
  btnText: { color: "#0f0f23", fontWeight: "800" },
  error: { color: "#FCA5A5", marginBottom: 10 },
  empty: { color: "#a0a0b0", textAlign: "center", marginTop: 40 },
});
