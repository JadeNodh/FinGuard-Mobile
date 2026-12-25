import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { EXPENSE_CATEGORIES, categoryIcon } from "@/constants/Categories";
import { useAuth } from "@/contexts/AuthContext";
import { useLoad } from "@/hooks/useLoad";
import { deleteBudget, getGoal, getSummary, saveBudget, saveGoal } from "@/lib/api";
import { confirm } from "@/lib/confirm";
import { money, monthName, parseAmount } from "@/lib/format";

const NO_BUDGET = { category: "", limit: "" };
const NO_GOAL = { name: "Emergency Fund", target: "", saved: "0" };

export default function BudgetPage() {
  const router = useRouter();
  const { token } = useAuth();
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  const { data, error, loading, reload } = useLoad(
    useCallback(async () => {
      const [summary, goal] = await Promise.all([getSummary(token, month, year), getGoal(token)]);
      return { ...summary, goal };
    }, [token, month, year])
  );

  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [newBudget, setNewBudget] = useState(NO_BUDGET);
  const [goalForm, setGoalForm] = useState(NO_GOAL);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // The usual categories, then any the user typed for this month's expenses
  const pickable = [
    ...EXPENSE_CATEGORIES,
    ...(data?.expenseCategories ?? [])
      .map((c) => c.category)
      .filter((c) => !EXPENSE_CATEGORIES.some((e) => e.toLowerCase() === c.toLowerCase())),
  ];

  const openBudgets = () => {
    setFormError("");
    setBudgetModalOpen(true);
  };
  const openGoal = () => {
    const goal = data?.goal;
    setFormError("");
    setGoalForm(goal ? { name: goal.name, target: String(goal.target), saved: String(goal.saved) } : NO_GOAL);
    setGoalModalOpen(true);
  };

  // Saves, then reloads. Returns whether it worked, so the form can close.
  const save = async (action) => {
    setFormError("");
    setSaving(true);
    try {
      await action();
      await reload();
      return true;
    } catch (e) {
      setFormError(e.message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const onSaveBudget = async () => {
    const limit_amount = parseAmount(newBudget.limit);
    if (!newBudget.category) return setFormError("Select a category.");
    if (!(limit_amount > 0)) return setFormError("Enter a limit above zero.");
    const saved = await save(() => saveBudget(token, { category: newBudget.category, limit_amount, month, year }));
    if (saved) setNewBudget(NO_BUDGET);
  };

  const onDeleteBudget = (b) =>
    confirm("Delete budget", `Remove the ${b.category} budget for this month?`, "Delete", () =>
      save(() => deleteBudget(token, b.id))
    );

  const onSaveGoal = async () => {
    const target = parseAmount(goalForm.target);
    const saved = parseAmount(goalForm.saved);
    if (!goalForm.name.trim()) return setFormError("Enter a name.");
    if (!(target > 0)) return setFormError("Enter a target above zero.");
    if (!(saved >= 0)) return setFormError("Enter how much you have saved, or 0.");
    if (await save(() => saveGoal(token, { name: goalForm.name.trim(), target, saved }))) setGoalModalOpen(false);
  };

  const renderContent = () => {
    const { income, expenses, budgets, insights, history, goal } = data;
    const left = income - expenses;
    const goalRatio = goal ? goal.saved / goal.target : 0;

    return (
      <>
        <View style={[styles.cardsRow, { paddingHorizontal: 12 }]}>
          <SummaryCard color="#22c55e" label="Income" value={income} icon="trending-up" />
          <SummaryCard color="#ef4444" label="Expenses" value={expenses} icon="trending-down" />
          <SummaryCard color={left >= 0 ? "#60a5fa" : "#f59e0b"} label="Left" value={left} icon="bar-chart-2" />
        </View>

        <View style={[styles.card, { marginHorizontal: 12 }]}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
              <Feather name="target" size={18} color="#60a5fa" />
              <Text style={[styles.cardTitle, { marginLeft: 8, flex: 1 }]} numberOfLines={1}>
                {goal ? goal.name : "Savings Goal"}
              </Text>
            </View>
            <TouchableOpacity onPress={openGoal} accessibilityRole="button" accessibilityLabel="Edit savings goal" hitSlop={12}>
              <Feather name="edit-2" size={16} color="#C9C9C9" />
            </TouchableOpacity>
          </View>
          {goal ? (
            <>
              <View style={[styles.rowBetween, { marginTop: 4 }]}>
                <Text style={styles.goalMain}>{money(goal.saved)}</Text>
                <Text style={styles.goalSub}>of {money(goal.target)}</Text>
              </View>
              <View style={styles.progressBar}>
                <View style={[styles.progressFill, { width: `${Math.min(goalRatio, 1) * 100}%` }]} />
              </View>
              <Text style={styles.progressText}>{Math.floor(goalRatio * 100)}% complete</Text>
            </>
          ) : (
            <TouchableOpacity accessibilityRole="button" onPress={openGoal}>
              <Text style={[styles.linkTxt, { marginTop: 8 }]}>Set a savings goal</Text>
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          activeOpacity={0.85}
          onPress={() => router.push("/(app)/plan")}
          style={[styles.card, styles.planCard]}
        >
          <MaterialCommunityIcons name="chart-timeline-variant" size={24} color="#4ade80" />
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>AI Plan</Text>
            <Text style={styles.cardSub}>See this month’s forecast and a suggested budget</Text>
          </View>
          <Feather name="chevron-right" size={20} color="#C9C9C9" />
        </TouchableOpacity>

        <View style={[styles.card, { marginHorizontal: 12 }]}>
          <Text style={styles.cardTitle}>Budget vs Spending</Text>
          {budgets.length === 0 ? (
            <View style={styles.emptyBox}>
              <Feather name="target" size={28} color="#9aa0a6" />
              <Text style={styles.emptyTxt}>No budgets for {monthName(month, year)}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={openBudgets}>
                <Text style={styles.linkTxt}>Create your first budget</Text>
              </TouchableOpacity>
            </View>
          ) : (
            budgets.map((b) => <BudgetRow key={b.id} budget={b} />)
          )}
        </View>

        <View style={[styles.card, { marginHorizontal: 12 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
            <MaterialCommunityIcons name="lightbulb-on-outline" size={20} color="#60a5fa" />
            <Text style={[styles.cardTitle, { marginLeft: 8 }]}>Insights</Text>
          </View>
          {insights.map((ins) => <InsightPill key={ins.text} type={ins.type} text={ins.text} />)}
        </View>

        <SpendingTrend history={history} />
      </>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={loading && !!data}
            onRefresh={reload}
            tintColor="#60a5fa"
            colors={["#60a5fa"]}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title} accessibilityRole="header">
              Budget
            </Text>
            <Text style={styles.subTitle}>{monthName(month, year)}</Text>
          </View>
          <TouchableOpacity
            style={styles.manageBtn}
            accessibilityRole="button"
            onPress={openBudgets}
            activeOpacity={0.85}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Feather name="sliders" size={16} color="#fff" />
            <Text style={styles.manageBtnText}>Manage</Text>
          </TouchableOpacity>
        </View>

        {!!error && (
          <Pressable accessibilityRole="button" onPress={reload}>
            <Text style={[styles.errorText, { margin: 16 }]}>{error} Tap to try again.</Text>
          </Pressable>
        )}
        {data ? renderContent() : !error && <ActivityIndicator color="#60a5fa" size="large" style={{ marginTop: 60 }} />}
      </ScrollView>

      {/* --- Budget Modal --- */}
      <Modal transparent visible={budgetModalOpen} animationType="fade" onRequestClose={() => setBudgetModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setBudgetModalOpen(false)} />
        <KeyboardAvoidingView style={styles.modalWrap} pointerEvents="box-none" behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <View style={[styles.modalCard, { maxHeight: "80%" }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Monthly Budgets</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" onPress={() => setBudgetModalOpen(false)} hitSlop={8}>
                <Feather name="x" size={20} color="#C9C9C9" />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Category</Text>
            <Pressable onPress={() => setCategoryPickerOpen(true)} style={styles.inputBox}>
              <Text style={styles.inputText} numberOfLines={1}>
                {newBudget.category || "Select Category"}
              </Text>
              <Feather name="chevron-down" size={16} color="#9aa0a6" />
            </Pressable>

            <Text style={[styles.inputLabel, { marginTop: 12 }]}>Budget Limit (LKR)</Text>
            <TextInput
              keyboardType="decimal-pad"
              value={newBudget.limit}
              onChangeText={(limit) => setNewBudget({ ...newBudget, limit })}
              placeholder="0.00"
              placeholderTextColor="#888EA0"
              style={styles.textInput}
              returnKeyType="done"
            />

            {!!formError && <Text style={styles.errorText}>{formError}</Text>}

            <TouchableOpacity
              style={[styles.primaryBtn, { marginTop: 14 }]}
              accessibilityRole="button"
              onPress={onSaveBudget}
              disabled={saving}
            >
              {saving ? <ActivityIndicator color="#0f0f23" /> : <Text style={styles.primaryBtnText}>Save Budget</Text>}
            </TouchableOpacity>

            <View style={{ marginTop: 18 }}>
              <Text style={styles.modalSubtitle}>This month</Text>
              <ScrollView style={{ maxHeight: 260 }}>
                {(data?.budgets ?? []).map((b) => (
                  <View key={b.id} style={styles.modalBudgetRow}>
                    <Text style={styles.modalBudgetTxt} numberOfLines={1}>
                      {categoryIcon(b.category)} {b.category}, {money(b.limit_amount)}
                    </Text>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Delete ${b.category} budget`} onPress={() => onDeleteBudget(b)} hitSlop={8}>
                      <Feather name="trash-2" size={18} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                ))}
                {data?.budgets.length === 0 && (
                  <Text style={[styles.modalBudgetTxt, { opacity: 0.7 }]}>No budgets yet</Text>
                )}
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* --- Category Picker Modal --- */}
      <Modal transparent visible={categoryPickerOpen} animationType="fade" onRequestClose={() => setCategoryPickerOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setCategoryPickerOpen(false)} />
        <View style={[styles.pickerCard, { maxHeight: "70%" }]}>
          <View style={styles.rowBetween}>
            <Text style={styles.modalTitle}>Select Category</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" onPress={() => setCategoryPickerOpen(false)} hitSlop={8}>
              <Feather name="x" size={20} color="#C9C9C9" />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ maxHeight: 320 }}>
            {pickable.map((c) => (
              <Pressable
                key={c}
                onPress={() => {
                  setNewBudget({ ...newBudget, category: c });
                  setCategoryPickerOpen(false);
                }}
                style={({ pressed }) => [styles.pickerRow, pressed && { backgroundColor: "#1f2437" }]}
              >
                <Text style={styles.pickerTxt} numberOfLines={1}>
                  {categoryIcon(c)} {c}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>

      {/* --- Savings Modal --- */}
      <Modal transparent visible={goalModalOpen} animationType="fade" onRequestClose={() => setGoalModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setGoalModalOpen(false)} />
        <KeyboardAvoidingView style={styles.modalWrap} pointerEvents="box-none" behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <View style={[styles.modalCard, { maxHeight: "70%" }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Savings Goal</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" onPress={() => setGoalModalOpen(false)} hitSlop={8}>
                <Feather name="x" size={20} color="#C9C9C9" />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Name</Text>
            <TextInput
              value={goalForm.name}
              onChangeText={(name) => setGoalForm({ ...goalForm, name })}
              style={styles.textInput}
              maxLength={36}
              placeholder="Goal name"
              placeholderTextColor="#888EA0"
            />

            <Text style={styles.inputLabel}>Target Amount (LKR)</Text>
            <TextInput
              keyboardType="decimal-pad"
              value={goalForm.target}
              onChangeText={(target) => setGoalForm({ ...goalForm, target })}
              style={styles.textInput}
              placeholder="e.g. 50000"
              placeholderTextColor="#888EA0"
            />

            <Text style={styles.inputLabel}>Current Saved (LKR)</Text>
            <TextInput
              keyboardType="decimal-pad"
              value={goalForm.saved}
              onChangeText={(saved) => setGoalForm({ ...goalForm, saved })}
              style={styles.textInput}
              placeholder="e.g. 15000"
              placeholderTextColor="#888EA0"
            />

            {!!formError && <Text style={styles.errorText}>{formError}</Text>}

            <TouchableOpacity
              style={[styles.primaryBtn, { marginTop: 14 }]}
              accessibilityRole="button"
              onPress={onSaveGoal}
              disabled={saving}
            >
              <Text style={styles.primaryBtnText}>{saving ? "Saving..." : "Save Goal"}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

/* ----------------- small components ----------------- */
// Three cards share the width, so these totals leave out the cents
const SummaryCard = ({ color, label, value, icon }) => (
  <View style={styles.sumCard}>
    <View style={styles.rowBetween}>
      <Text style={styles.sumLabel}>{label}</Text>
      <Feather name={icon} color={color} size={16} />
    </View>
    <Text style={styles.sumValue} numberOfLines={1} adjustsFontSizeToFit>{money(Math.round(value))}</Text>
  </View>
);

function BudgetRow({ budget: { category, limit_amount, spent } }) {
  const ratio = spent / limit_amount;
  const over = spent > limit_amount;
  const color = over ? "#ef4444" : ratio >= 0.8 ? "#f59e0b" : "#22c55e";
  return (
    <View style={styles.budgetRow}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text style={styles.catEmoji}>{categoryIcon(category)}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.budgetCat} numberOfLines={1}>{category}</Text>
          <Text style={styles.budgetSub}>{money(spent)} of {money(limit_amount)}</Text>
        </View>
        <Text style={styles.percentTxt}>{Math.round(ratio * 100)}%</Text>
      </View>
      <View style={styles.progressSlim}>
        <View style={[styles.progressSlimFill, { width: `${Math.min(ratio, 1) * 100}%`, backgroundColor: color }]} />
      </View>
      <Text style={[styles.budgetSub, { color, marginTop: 8 }]}>
        {over ? `${money(spent - limit_amount)} over budget` : `${money(limit_amount - spent)} left`}
      </Text>
    </View>
  );
}

// One bar for each month's spending, with that month's budget written beside it
function SpendingTrend({ history }) {
  const highest = Math.max(1, ...history.map((h) => h.spent));
  return (
    <View style={[styles.card, { marginHorizontal: 12 }]}>
      <Text style={styles.cardTitle}>Spending Trends</Text>
      <Text style={styles.cardSub}>Last 6 months</Text>
      {history.map((h) => (
        <View key={`${h.year}-${h.month}`} style={styles.trendRow}>
          <Text style={styles.trendMonth}>{monthName(h.month, h.year, "short")}</Text>
          <View style={{ flex: 1 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.trendValue}>{money(h.spent)}</Text>
              {h.budget > 0 && <Text style={styles.budgetSub}>Budget {money(h.budget)}</Text>}
            </View>
            <View style={[styles.progressSlim, { marginTop: 4 }]}>
              <View style={[styles.progressSlimFill, { width: `${(h.spent / highest) * 100}%`, backgroundColor: "#60a5fa" }]} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const InsightPill = ({ type, text }) => {
  const bg = type === "warning" ? "#3c1111" : type === "success" ? "#0f2e21" : type === "suggestion" ? "#141a33" : "#101427";
  const border = type === "warning" ? "#5b1c1c" : type === "success" ? "#1d5c43" : type === "suggestion" ? "#243047" : "#1b2238";
  const fg = type === "warning" ? "#fecaca" : type === "success" ? "#bbf7d0" : type === "suggestion" ? "#c7d2fe" : "#e5e7eb";
  return (
    <View style={[styles.insight, { backgroundColor: bg, borderColor: border, borderWidth: 1 }]}>
      <Text style={[styles.insightTxt, { color: fg }]}>{text}</Text>
    </View>
  );
};

/* ----------------- styles ----------------- */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f0f23" },

  header: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 12,
    backgroundColor: "#1a1a2e",
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { color: "#fff", fontSize: 20, fontWeight: "800" },
  subTitle: { color: "#a0a0b0", marginTop: 2, fontSize: 12 },
  manageBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#3b82f6",
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  manageBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },


  cardsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  sumCard: {
    flex: 1,
    backgroundColor: "#1a1a2e",
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: "#2a2a3e",
  },
  sumLabel: { color: "#C9C9C9", fontSize: 12, fontWeight: "600" },
  sumValue: { fontSize: 14, fontWeight: "900", marginTop: 4, color: "#fff" },

  card: {
    backgroundColor: "#1a1a2e",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#2a2a3e",
    marginTop: 12,
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardTitle: { color: "#fff", fontWeight: "800", fontSize: 16 },
  cardSub: { color: "#a0a0b0", marginTop: 4, fontSize: 12 },

  planCard: { marginHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 12, borderColor: "#1d5c43" },

  goalMain: { color: "#60a5fa", fontSize: 18, fontWeight: "800" },
  goalSub: { color: "#C9C9C9", fontSize: 12 },

  progressBar: {
    height: 8,
    backgroundColor: "#243047",
    borderRadius: 6,
    overflow: "hidden",
    marginTop: 8,
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#3b82f6",
    borderRadius: 6,
  },
  progressText: { color: "#a0a0b0", marginTop: 6, fontSize: 12 },


  emptyBox: { alignItems: "center", paddingVertical: 16, gap: 6 },
  emptyTxt: { color: "#9aa0a6", fontSize: 13 },
  linkTxt: { color: "#60a5fa", fontWeight: "700", marginTop: 2 },

  budgetRow: {
    backgroundColor: "#12172a",
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#243047",
  },
  catEmoji: { fontSize: 22, marginRight: 10 },
  budgetCat: { color: "#fff", fontWeight: "700", marginBottom: 2 },
  budgetSub: { color: "#a0a0b0", fontSize: 12 },
  progressSlim: {
    height: 6,
    backgroundColor: "#243047",
    borderRadius: 4,
    overflow: "hidden",
    marginTop: 10,
  },
  progressSlimFill: { height: "100%" },
  percentTxt: { color: "#C9C9C9", fontSize: 12 },


  insight: {
    padding: 10,
    borderRadius: 10,
    marginTop: 8,
  },
  insightTxt: { fontSize: 13 },




  trendRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12 },
  trendMonth: { color: "#C9C9C9", width: 34, fontSize: 13 },
  trendValue: { color: "#fff", fontWeight: "700", fontSize: 13 },
  errorText: { color: "#FCA5A5", marginTop: 10 },

  modalWrap: { flex: 1, justifyContent: "center", padding: 12 },
  backdrop: { position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.45)" },

  modalCard: {
    backgroundColor: "#1a1a2e",
    borderRadius: 16,
    padding: 14,
    borderColor: "#2a2a3e",
    borderWidth: 1,
  },
  modalTitle: { color: "#fff", fontWeight: "800", fontSize: 16 },
  modalSubtitle: { color: "#fff", fontWeight: "800", marginTop: 8, marginBottom: 6 },
  modalBudgetRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#0f0f23",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#2a2a3e",
    padding: 10,
    marginTop: 8,
  },
  modalBudgetTxt: { color: "#C9C9C9", flex: 1, marginRight: 8 },

  inputLabel: { color: "#C9C9C9", marginTop: 10, marginBottom: 6 },
  inputBox: {
    borderWidth: 1,
    borderColor: "#2a2a3e",
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#0f0f23",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  inputText: { color: "#fff", flex: 1, marginRight: 8 },
  textInput: {
    borderWidth: 1,
    borderColor: "#2a2a3e",
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 10,
    color: "#fff",
    backgroundColor: "#0f0f23",
  },
  primaryBtn: {
    backgroundColor: "#4ade80",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    height: 46,
  },
  primaryBtnText: { color: "#0f0f23", fontWeight: "900" },

  pickerCard: {
    position: "absolute",
    left: 12,
    right: 12,
    top: "22%",
    backgroundColor: "#1a1a2e",
    borderRadius: 16,
    padding: 14,
    borderColor: "#2a2a3e",
    borderWidth: 1,
  },
  pickerRow: {
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  pickerTxt: { color: "#fff", fontWeight: "600" },
});
