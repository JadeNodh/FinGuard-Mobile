import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/contexts/AuthContext";
import { matchCategory, suggestCategory } from "@/constants/Categories";
import { addTransaction, updateTransaction } from "@/lib/api";
import { isRealDate, parseAmount, today } from "@/lib/format";

// The form behind adding and editing. `existing` is the transaction to edit.
export default function TransactionForm({ type, title, subtitle, categories, accent, existing }) {
  const router = useRouter();
  const { token } = useAuth();

  const [category, setCategory] = useState(existing?.category ?? "");
  const [amount, setAmount] = useState(existing ? String(existing.amount) : "");
  const [date, setDate] = useState(existing?.date ?? today);
  const [description, setDescription] = useState(existing?.description ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const suggestion = suggestCategory(category, categories);

  // Opened from a link or a browser refresh, there is no screen to go back to
  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/dashboard"));

  async function onSubmit() {
    const value = parseAmount(amount);
    if (!category.trim()) return setError("Choose or type a category.");
    if (!(value > 0)) return setError("Enter an amount above zero.");
    if (!isRealDate(date)) return setError("Enter a real date, such as 2026-12-31.");

    setError("");
    setSaving(true);
    try {
      const transaction = { type, category: matchCategory(category, categories), amount: value, date, description };
      await (existing ? updateTransaction(token, existing.id, transaction) : addTransaction(token, transaction));
      close();
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={s.wrap} edges={["bottom"]}>
      <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>{title}</Text>
        <Text style={s.sub}>{subtitle}</Text>

        <Text style={s.label}>Category</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
          {categories.map((c) => (
            <Pressable
              key={c}
              accessibilityRole="button"
              style={[s.chip, category === c && { borderColor: accent, backgroundColor: accent + "26" }]}
              onPress={() => setCategory(c)}
            >
              <Text style={[s.chipTxt, category === c && { color: accent }]}>{c}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Field value={category} onChangeText={setCategory} placeholder="Or type a custom category" maxLength={50} />
        {suggestion && (
          <Pressable accessibilityRole="button" onPress={() => setCategory(suggestion)}>
            <Text style={[s.suggestion, { color: accent }]}>Use {suggestion} instead?</Text>
          </Pressable>
        )}

        <Text style={s.label}>Amount (LKR)</Text>
        <Field value={amount} onChangeText={setAmount} placeholder="0.00" keyboardType="decimal-pad" />

        <Text style={s.label}>Date (YYYY-MM-DD)</Text>
        <Field value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />

        <Text style={s.label}>Description</Text>
        <Field
          value={description}
          onChangeText={setDescription}
          placeholder="Optional note"
          maxLength={500}
          style={{ height: 90, textAlignVertical: "top" }}
          multiline
        />

        {!!error && <Text style={s.error}>{error}</Text>}

        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [s.btn, { backgroundColor: accent }, pressed && { opacity: 0.9 }]}
          onPress={onSubmit}
          disabled={saving}
        >
          <Text style={s.btnTxt}>{saving ? "Saving..." : existing ? "Save Changes" : title}</Text>
        </Pressable>

        <Pressable accessibilityRole="button" style={s.linkBtn} onPress={close}>
          <Text style={s.linkTxt}>Cancel</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const Field = ({ style, ...props }) => (
  <TextInput placeholderTextColor="#8b90a6" style={[s.input, style]} {...props} />
);

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#0f0f23" },
  container: { padding: 20, paddingBottom: 40 },
  title: { color: "#fff", fontSize: 24, fontWeight: "900" },
  sub: { color: "#a0a0b0", marginTop: 4, marginBottom: 16 },
  label: { color: "#c9cfd6", marginTop: 14, marginBottom: 8, fontWeight: "700" },
  input: {
    backgroundColor: "#101522",
    borderColor: "#20263a",
    borderWidth: 1,
    borderRadius: 12,
    color: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  chipRow: { gap: 8, paddingVertical: 8 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#2a2a3e",
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#0f1322",
  },
  chipTxt: { color: "#c9cfd6", fontSize: 12, fontWeight: "700" },
  btn: {
    marginTop: 20,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  btnTxt: { color: "#0f0f23", fontWeight: "900" },
  suggestion: { fontWeight: "700", marginTop: 8 },
  error: { color: "#FCA5A5", marginTop: 14 },
  linkBtn: { alignItems: "center", marginTop: 10 },
  linkTxt: { color: "#a0a0b0", fontWeight: "700" },
});
