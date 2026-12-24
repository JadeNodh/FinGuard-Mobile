import React, { useCallback } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import TransactionForm from "@/components/TransactionForm";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/constants/Categories";
import { useAuth } from "@/contexts/AuthContext";
import { useLoad } from "@/hooks/useLoad";
import { getTransaction } from "@/lib/api";

export default function EditTransaction() {
  const { id } = useLocalSearchParams();
  const { token } = useAuth();
  const { data, error } = useLoad(useCallback(() => getTransaction(token, id), [token, id]));

  if (!data) {
    return (
      <View style={styles.wrap}>
        {error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color="#4ade80" size="large" />}
      </View>
    );
  }
  const income = data.type === "income";
  return (
    <TransactionForm
      type={data.type}
      title={income ? "Edit Income" : "Edit Expense"}
      subtitle="Correct anything that is wrong"
      categories={income ? INCOME_CATEGORIES : EXPENSE_CATEGORIES}
      accent={income ? "#10b981" : "#ef4444"}
      existing={data}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#0f0f23", justifyContent: "center", padding: 20 },
  error: { color: "#FCA5A5", textAlign: "center" },
});
