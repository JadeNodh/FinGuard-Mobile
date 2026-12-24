import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { PieChart } from "react-native-chart-kit";
import TransactionRow from "@/components/TransactionRow";
import { useAuth } from "@/contexts/AuthContext";
import { useLoad } from "@/hooks/useLoad";
import { getGoal, getSummary, getTransactions } from "@/lib/api";
import { money, monthName } from "@/lib/format";

const EXPENSE_COLORS = ["#ef4444", "#f97316", "#eab308", "#8b5cf6", "#3b82f6", "#94a3b8"];
const INCOME_COLORS = ["#10b981", "#38bdf8", "#facc15", "#a78bfa", "#fb923c", "#94a3b8"];

export default function Dashboard() {
  const router = useRouter();
  const { token, user } = useAuth();
  const { width } = useWindowDimensions();
  const [active, setActive] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);

  const { data, error, loading, reload } = useLoad(
    useCallback(async () => {
      const now = new Date();
      const month = now.getMonth() + 1;
      const year = now.getFullYear();
      const [summary, goal, recent] = await Promise.all([
        getSummary(token, month, year),
        getGoal(token),
        getTransactions(token, 5),
      ]);
      return { summary, goal, recent, monthTitle: monthName(month, year) };
    }, [token])
  );

  const CARD_WIDTH = Math.min(Math.round(width * 0.85), 420);
  const SPACING = 16;
  const ITEM_SIZE = CARD_WIDTH + SPACING;
  const SIDE_PAD = Math.min((width - CARD_WIDTH) / 2, 20);

  const onMomentumEnd = (e) => setActive(Math.round(e.nativeEvent.contentOffset.x / ITEM_SIZE));

  const renderContent = () => {
    const { summary, goal, recent, monthTitle } = data;
    const { balance, income, expenses, budgets, incomeCategories, expenseCategories } = summary;
    const budgetTotal = budgets.reduce((sum, b) => sum + b.limit_amount, 0);
    const budgetSpent = budgets.reduce((sum, b) => sum + b.spent, 0);
    const saved = income - expenses;

    const cards = [
      { key: "balance", title: "Current Balance", value: money(balance), subtitle: "All income minus all expenses", accent: "#22c55e" },
      { key: "income", title: "Month's Income", value: money(income), subtitle: monthTitle, accent: "#3b82f6" },
      { key: "expense", title: "Month's Expense", value: money(expenses), subtitle: monthTitle, accent: "#f59e0b" },
    ];
    const stats = [
      { label: "Budget Used", ratio: budgetTotal > 0 ? budgetSpent / budgetTotal : null, color: "#ff4757" },
      { label: "Income Kept", ratio: income > 0 ? saved / income : null, color: "#4ade80" },
      { label: "Savings Goal", ratio: goal ? goal.saved / goal.target : null, color: "#3742fa" },
    ];

    return (
      <>
        <View style={{ marginTop: 16 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={ITEM_SIZE}
            decelerationRate="fast"
            snapToAlignment="center"
            contentContainerStyle={{ paddingHorizontal: SIDE_PAD }}
            onMomentumScrollEnd={onMomentumEnd}
            scrollEventThrottle={16}
          >
            {cards.map((item) => (
              <View
                key={item.key}
                style={[styles.card, { width: CARD_WIDTH, marginRight: SPACING }]}
              >
                <View style={[styles.cardAccent, { backgroundColor: item.accent }]} />
                <View style={styles.cardHeader}>
                  <Text style={styles.cardLabel}>{item.title}</Text>
                </View>
                <Text style={styles.cardValue}>{item.value}</Text>
                <Text style={styles.cardSub}>{item.subtitle}</Text>
              </View>
            ))}
          </ScrollView>

          {/* Dots Indicator */}
          <View style={styles.dotsRow}>
            {cards.map((_, i) => (
              <View
                key={`dot-${i}`}
                style={[
                  styles.dot,
                  {
                    width: active === i ? 22 : 6,
                    opacity: active === i ? 1 : 0.35,
                  },
                ]}
              />
            ))}
          </View>
        </View>

        <View style={styles.statsContainer}>
          {stats.map(({ label, ratio, color }) => (
            <View key={label} style={styles.statCard}>
              <View style={[styles.statCircle, { borderColor: color }]}>
                <Text style={styles.statNumber}>{ratio === null ? "Not set" : `${Math.round(ratio * 100)}%`}</Text>
              </View>
              <Text style={styles.statLabel}>{label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.progressContainer}>
          <View style={styles.progressSection}>
            <Text style={styles.progressTitle}>Budgeted Spending</Text>
            {budgetTotal > 0 ? (
              <>
                <Progress ratio={budgetSpent / budgetTotal} color="#ff4757" />
                <Text style={styles.progressText}>{money(budgetSpent)} of {money(budgetTotal)}</Text>
              </>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)/budget")}>
                <Text style={styles.viewAllText}>Set your first budget</Text>
              </Pressable>
            )}
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
          <Text style={styles.sectionTitle}>Your Income & Expense Summary</Text>
          <Text style={{ color: "#a0a0b0", marginBottom: 12 }}>{monthTitle}</Text>
          <CategoryPie title="Expense Categories" categories={expenseCategories} colors={EXPENSE_COLORS} width={width} />
          <CategoryPie title="Income Sources" categories={incomeCategories} colors={INCOME_COLORS} width={width} />
        </View>

        <HealthCard income={income} expenses={expenses} balance={balance} />

        <View style={styles.transactionsContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Transactions</Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => router.push("/(tabs)/transactions")}>
              <Text style={styles.viewAllText}>View All</Text>
            </TouchableOpacity>
          </View>
          {recent.length === 0 && <Text style={styles.progressText}>Tap + to add your first income or expense.</Text>}
          {recent.map((t) => <TransactionRow key={t.id} item={t} />)}
        </View>
      </>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.phoneNumber}>Welcome back, {user?.full_name || user?.username}</Text>
        <Text style={styles.greetingText}>FinGuard Dashboard</Text>
      </View>

      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} tintColor="#4ade80" />}
      >
        {!!error && (
          <Pressable accessibilityRole="button" onPress={reload}>
            <Text style={styles.error}>{error} Tap to try again.</Text>
          </Pressable>
        )}
        {data ? renderContent() : !error && <ActivityIndicator color="#4ade80" size="large" style={{ marginTop: 60 }} />}
      </ScrollView>

      {/* Floating Action Button */}
      <TouchableOpacity style={styles.fab} activeOpacity={0.9} accessibilityRole="button" accessibilityLabel="Add income or expense" onPress={() => setSheetOpen(true)}>
        <Text style={{ color: "#0f0f23", fontSize: 24, fontWeight: "900" }}>＋</Text>
      </TouchableOpacity>

      {/* Mini Action Sheet for FAB */}
      <Modal
        transparent
        visible={sheetOpen}
        animationType="fade"
        onRequestClose={() => setSheetOpen(false)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setSheetOpen(false)}>
          <View />
        </Pressable>
        <View style={styles.sheetCard}>
          <Text style={styles.sheetTitle}>Quick Add</Text>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.sheetBtn, pressed && { opacity: 0.9 }]}
            onPress={() => {
              setSheetOpen(false);
              router.push("/(app)/add-income");
            }}
          >
            <Text style={styles.sheetBtnText}>Add Income</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.sheetBtn, pressed && { opacity: 0.9 }]}
            onPress={() => {
              setSheetOpen(false);
              router.push("/(app)/add-expense");
            }}
          >
            <Text style={styles.sheetBtnText}>Add Expense</Text>
          </Pressable>
          <Pressable onPress={() => setSheetOpen(false)} style={styles.sheetCancel}>
            <Text style={styles.sheetCancelText}>Cancel</Text>
          </Pressable>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const Progress = ({ ratio, color }) => (
  <View style={styles.progressBar}>
    <View style={[styles.progressFill, { width: `${Math.min(Math.max(ratio, 0), 1) * 100}%`, backgroundColor: color }]} />
  </View>
);

// Shows the five largest categories and adds the rest together
function CategoryPie({ title, categories, colors, width }) {
  const slices = categories.slice(0, 5);
  const rest = categories.slice(5).reduce((sum, c) => sum + c.total, 0);
  if (rest > 0) slices.push({ category: "Everything else", total: rest });

  return (
    <View style={styles.chartCard}>
      <Text style={styles.chartTitle}>{title}</Text>
      {slices.length === 0 ? (
        <Text style={styles.progressText}>Nothing recorded this month.</Text>
      ) : (
        <>
          <PieChart
            data={slices.map((c, i) => ({ name: c.category, population: c.total, color: colors[i] }))}
            width={Math.min(width - 68, 380)}
            height={180}
            chartConfig={chartConfig}
            accessor="population"
            backgroundColor="transparent"
            paddingLeft={String(Math.min(width - 68, 380) / 4)}
            hasLegend={false}
          />
          {slices.map((c, i) => (
            <View key={c.category} style={styles.legendRow}>
              <View style={[styles.legendDot, { backgroundColor: colors[i] }]} />
              <Text style={styles.legendName} numberOfLines={1}>{c.category}</Text>
              <Text style={styles.legendValue}>{money(c.total)}</Text>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

function HealthCard({ income, expenses, balance }) {
  if (income === 0 || expenses === 0) {
    return (
      <View style={styles.healthCard}>
        <Text style={styles.healthTitle}>Financial Health Score</Text>
        <Text style={styles.healthHint}>Add this month’s income and expenses to see your score.</Text>
      </View>
    );
  }
  const score = getFinancialHealthScore({ income, expenses, balance });
  return (
    <View style={styles.healthCard}>
      <Text style={styles.healthTitle}>Financial Health Score</Text>
      <Text style={[styles.healthScore, { color: scoreToColor(score) }]}>{score}</Text>
      <Text style={styles.healthHint}>{healthMessage(score)}</Text>
      <View style={styles.tipRow}>
        <Bullet>Keep expenses under 50% of income</Bullet>
        <Bullet>Build a balance that covers six months</Bullet>
      </View>
    </View>
  );
}

// 50 points to start, up to 25 for spending little of your income, and up to
// 25 for a balance that would cover months of spending
function getFinancialHealthScore({ income, expenses, balance }) {
  const spendRatio = expenses / income;
  const monthsCovered = balance / expenses;
  let score = 50;

  if (spendRatio <= 0.5) score += 25;
  else if (spendRatio <= 0.7) score += 15;
  else if (spendRatio <= 0.9) score += 5;
  else if (spendRatio > 1) score -= 25;

  if (monthsCovered >= 6) score += 25;
  else if (monthsCovered >= 3) score += 15;
  else if (monthsCovered >= 1) score += 5;
  else if (monthsCovered < 0) score -= 25;

  return score;
}

function scoreToColor(score) {
  if (score >= 75) return "#10b981";
  if (score >= 50) return "#eab308";
  return "#ef4444";
}

function healthMessage(score) {
  if (score >= 75) return "Great shape. Keep growing your cushion.";
  if (score >= 50) return "Stable. Trim expenses and boost savings.";
  return "Tight. Focus on lowering your spending.";
}

const Bullet = ({ children }) => (
  <View style={{ flexDirection: "row", alignItems: "center", marginTop: 6 }}>
    <View
      style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "#4ade80", marginRight: 8 }}
    />
    <Text style={{ color: "#C9CFD6", fontSize: 13 }}>{children}</Text>
  </View>
);

/* --------- Chart config (react-native-chart-kit) --------- */
const chartConfig = {
  backgroundColor: "transparent",
  backgroundGradientFrom: "#1a1a2e",
  backgroundGradientTo: "#1a1a2e",
  decimalPlaces: 0,
  color: () => "#FFFFFF",
  labelColor: () => "#C9C9C9",
};

/* ---------------- Styles ---------------- */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f0f23" },

  header: {
    backgroundColor: "#1a1a2e",
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  phoneNumber: { color: "#a0a0b0", fontSize: 16, fontWeight: "500" },
  greetingText: { color: "#4ade80", fontSize: 24, fontWeight: "bold" },

  scrollContainer: { flex: 1 },
  scrollContent: { paddingBottom: 100 },

  card: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
    overflow: "hidden",
  },
  cardAccent: { position: "absolute", left: 0, top: 0, bottom: 0, width: 6 },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  cardLabel: { color: "#666", fontSize: 16, fontWeight: "600" },
  cardValue: { color: "#000", fontSize: 30, fontWeight: "900", marginBottom: 4 },
  cardSub: { color: "#888", fontSize: 13, fontWeight: "500" },

  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 10,
    marginBottom: 4,
  },
  dot: { height: 6, borderRadius: 999, backgroundColor: "#4ade80", marginHorizontal: 3 },

  statsContainer: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginHorizontal: 20,
    marginBottom: 20,
    marginTop: 8,
  },
  statCard: { alignItems: "center" },
  statCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: "#ffffff",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 4,
    marginBottom: 8,
  },
  statNumber: { fontSize: 14, textAlign: "center", fontWeight: "bold", color: "#000" },
  statLabel: { color: "#ffffff", fontSize: 12, textAlign: "center" },

  progressContainer: { marginHorizontal: 20, marginBottom: 20 },
  progressSection: {
    backgroundColor: "#1a1a2e",
    padding: 20,
    borderRadius: 12,
    marginBottom: 12,
  },
  progressTitle: { color: "#ffffff", fontSize: 16, fontWeight: "600", marginBottom: 12 },
  progressBar: {
    height: 8,
    backgroundColor: "#2a2a3e",
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 8,
  },
  progressFill: { height: "100%", borderRadius: 4 },
  progressText: { color: "#a0a0b0", fontSize: 14 },

  chartCard: {
    backgroundColor: "#1a1a2e",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    marginBottom: 12,
    borderColor: "#2a2a3e",
    borderWidth: 1,
  },
  chartTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "700", alignSelf: "flex-start", marginBottom: 6 },

  legendRow: { flexDirection: "row", alignItems: "center", alignSelf: "stretch", gap: 10, paddingVertical: 5 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendName: { color: "#C9C9C9", flex: 1 },
  legendValue: { color: "#fff", fontWeight: "600" },
  error: { color: "#FCA5A5", margin: 20 },

  healthCard: {
    backgroundColor: "#1a1a2e",
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 20,
    marginTop: 4,
    marginBottom: 18,
    borderColor: "#2a2a3e",
    borderWidth: 1,
  },
  healthTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  healthScore: { fontSize: 36, fontWeight: "900", marginTop: 6 },
  healthHint: { color: "#C9CFD6", marginTop: 6, fontSize: 13 },
  tipRow: { marginTop: 10 },

  transactionsContainer: { marginHorizontal: 20, marginBottom: 20 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sectionTitle: { color: "#ffffff", fontSize: 20, fontWeight: "bold" },
  viewAllText: { color: "#4ade80", fontSize: 14, fontWeight: "600" },

  fab: {
    position: "absolute",
    right: 20,
    bottom: 30,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#4ade80",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 10,
    elevation: 8,
  },

  sheetBackdrop: { position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.45)" },
  sheetCard: {
    position: "absolute",
    bottom: 24,
    left: 16,
    right: 16,
    backgroundColor: "#1a1a2e",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#2a2a3e",
  },
  sheetTitle: { color: "#fff", fontWeight: "800", fontSize: 16, marginBottom: 8 },
  sheetBtn: {
    backgroundColor: "#0f0f23",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#2a2a3e",
  },
  sheetBtnText: { color: "#fff", fontWeight: "700", textAlign: "center" },
  sheetCancel: { marginTop: 10, alignItems: "center", paddingVertical: 8 },
  sheetCancelText: { color: "#a0a0b0", fontWeight: "600" },
});
