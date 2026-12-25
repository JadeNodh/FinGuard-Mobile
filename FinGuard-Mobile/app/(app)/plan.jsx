import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { categoryIcon } from "@/constants/Categories";
import { useAuth } from "@/contexts/AuthContext";
import { useLoad } from "@/hooks/useLoad";
import { getPlan, getPlanSummary, getSummary, saveBudgets } from "@/lib/api";
import { confirm } from "@/lib/confirm";
import { money, monthName } from "@/lib/format";

const WEEKS = ["Days 1 to 7", "Days 8 to 14", "Days 15 to 21", "Day 22 onwards"];
const METHODS = {
  average: "the average of your last 3 months",
  forest: "a model trained on your own months",
};
const rupees = (value) => money(Math.round(value));

export default function Plan() {
  const router = useRouter();
  const { token } = useAuth();
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const shortMonth = now.toLocaleDateString("en-US", { month: "long" });

  const { data, error, reload } = useLoad(
    useCallback(async () => {
      const [plan, summary] = await Promise.all([getPlan(token, month, year), getSummary(token, month, year)]);
      return { ...plan, spent: summary.expenses };
    }, [token, month, year])
  );

  // The rest of the plan does not wait for this, and does without it if it fails
  const [words, setWords] = useState(null);
  const ready = !!data?.ready;
  useEffect(() => {
    if (!ready) return;
    let open = true;
    getPlanSummary(token, month, year)
      .then(({ text }) => open && setWords(text))
      .catch(() => {});
    return () => {
      open = false;
    };
  }, [ready, token, month, year]);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const useBudget = () =>
    confirm(
      "Use this budget",
      `This sets your ${shortMonth} limits to the suggested amounts, replacing any you set for the same categories.`,
      "Use it",
      async () => {
        setSaving(true);
        setSaveError("");
        try {
          const budgets = data.budget.categories
            .map((c) => ({ category: c.category, limit_amount: Math.round(c.suggested) }))
            .filter((b) => b.limit_amount > 0);
          await saveBudgets(token, budgets, month, year);
          router.navigate("/(tabs)/budget");
        } catch (e) {
          setSaveError(e.message);
        } finally {
          setSaving(false);
        }
      }
    );

  const renderPlan = () => {
    const { forecast, budget, steps, spent } = data;
    const busiest = Math.max(...forecast.weeks, 1);
    const cut = budget.current - budget.planned;
    return (
      <>
        <View style={s.card}>
          <Text style={s.label}>{monthName(month, year)} forecast</Text>
          <Text style={s.big}>{rupees(forecast.total)}</Text>
          <Text style={s.muted}>
            Essentials {rupees(forecast.essential)}, everything else {rupees(forecast.other)}
          </Text>
          <Bar ratio={spent / forecast.total} color={spent > forecast.total ? "#ef4444" : "#4ade80"} />
          <Text style={s.muted}>{rupees(spent)} spent so far this month</Text>
          <Text style={s.note}>
            Based on {METHODS[forecast.method]}. You have {forecast.months_used} past months recorded. Tested on
            those, it was off by {rupees(forecast.average_miss)} on average.
          </Text>
        </View>

        <View style={s.card}>
          <Text style={s.cardTitle}>When you will spend it</Text>
          {forecast.weeks.map((amount, i) => (
            <View key={WEEKS[i]} style={{ marginTop: 12 }}>
              <View style={s.between}>
                <Text style={s.text}>{WEEKS[i]}</Text>
                <Text style={s.value}>{rupees(amount)}</Text>
              </View>
              <Bar ratio={amount / busiest} color="#60a5fa" />
            </View>
          ))}
        </View>

        {!!words && (
          <View style={s.card}>
            <Text style={s.cardTitle}>In short</Text>
            <Text style={[s.text, { marginTop: 8, lineHeight: 21 }]}>{words}</Text>
          </View>
        )}

        <View style={s.card}>
          <Text style={s.cardTitle}>Suggested budget</Text>
          <Text style={s.muted}>
            {cut >= 1
              ? `Spends ${rupees(cut)} less than your recent average, aiming to save ${Math.round(budget.target_savings_rate * 100)}% of your income.`
              : "Keeps your recent spending as it is."}
          </Text>
          {budget.categories.map((c) => (
            <View key={c.category} style={s.row}>
              <Text style={{ fontSize: 20 }}>{categoryIcon(c.category)}</Text>
              <Text style={[s.text, { flex: 1 }]} numberOfLines={1}>{c.category}</Text>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={s.value}>{rupees(c.suggested)}</Text>
                {c.current - c.suggested >= 1 && <Text style={s.was}>now {rupees(c.current)}</Text>}
              </View>
            </View>
          ))}
          {!!saveError && <Text style={s.error}>{saveError}</Text>}
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [s.btn, pressed && { opacity: 0.9 }]}
            onPress={useBudget}
            disabled={saving}
          >
            <Text style={s.btnText}>{saving ? "Saving..." : `Use as my ${shortMonth} budget`}</Text>
          </Pressable>
        </View>

        <View style={s.card}>
          <Text style={s.cardTitle}>What to do</Text>
          {steps.map((step) => (
            <Text key={step} style={[s.text, { marginTop: 8 }]}>{step}</Text>
          ))}
        </View>
      </>
    );
  };

  return (
    <SafeAreaView style={s.wrap} edges={["bottom"]}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {!!error && (
          <Pressable accessibilityRole="button" onPress={reload}>
            <Text style={s.error}>{error} Tap to try again.</Text>
          </Pressable>
        )}
        {!data && !error && (
          <View style={{ marginTop: 60, gap: 14 }}>
            <ActivityIndicator color="#4ade80" size="large" />
            <Text style={[s.muted, { textAlign: "center" }]}>Studying your past months...</Text>
          </View>
        )}
        {ready && renderPlan()}
        {data && !ready && (
          <View style={s.card}>
            <Text style={s.cardTitle}>Not enough months yet</Text>
            <Text style={[s.text, { marginTop: 8, lineHeight: 21 }]}>
              The plan learns from {data.months_needed} past months of spending, and you have {data.months_used}. You
              can add older expenses with their own dates.
            </Text>
            <Pressable accessibilityRole="button" style={s.btn} onPress={() => router.push("/(app)/add-expense")}>
              <Text style={s.btnText}>Add Expense</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const Bar = ({ ratio, color }) => (
  <View style={s.bar}>
    <View style={{ height: "100%", width: `${Math.min(ratio, 1) * 100}%`, backgroundColor: color }} />
  </View>
);

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#0f0f23" },
  card: { backgroundColor: "#1a1a2e", borderRadius: 14, borderWidth: 1, borderColor: "#2a2a3e", padding: 16, marginBottom: 12 },
  label: { color: "#4ade80", fontWeight: "700" },
  big: { color: "#fff", fontSize: 30, fontWeight: "900", marginVertical: 4 },
  cardTitle: { color: "#fff", fontSize: 16, fontWeight: "800" },
  text: { color: "#C9CFD6" },
  value: { color: "#fff", fontWeight: "700" },
  muted: { color: "#a0a0b0", fontSize: 13, marginTop: 4 },
  note: { color: "#a0a0b0", fontSize: 12, lineHeight: 17, marginTop: 12 },
  was: { color: "#a0a0b0", fontSize: 12 },
  between: { flexDirection: "row", justifyContent: "space-between" },
  bar: { height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: "#2a2a3e", marginTop: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 },
  btn: { backgroundColor: "#4ade80", borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 18 },
  btnText: { color: "#0f0f23", fontWeight: "900" },
  error: { color: "#FCA5A5", marginVertical: 10 },
});
