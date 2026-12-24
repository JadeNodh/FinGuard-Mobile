import React, { useMemo } from "react";
import { Dimensions, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Redirect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "@/contexts/AuthContext";

const { width } = Dimensions.get("window");

// Theme tokens
const GREEN = "#4ADE80";
const BG_DARK = "#0f0f23";
const CARD_DARK = "#17172b";
const TEXT = "#FFFFFF";
const MUTED = "#C9CFD6";
const BORDER = "#2a2a3e";

const FEATURES = [
  { title: "AI plan", text: "Forecasts your month from your past spending and suggests a budget.", iconSet: MaterialCommunityIcons, icon: "chart-timeline-variant" },
  { title: "Tips that fit you", text: "Simple advice based on what you spend.", iconSet: MaterialCommunityIcons, icon: "lightbulb-on-outline" },
  { title: "Budgets", text: "Set a limit for each category and see when you are close.", iconSet: Feather, icon: "target" },
  { title: "Made for Sri Lanka", text: "Every amount is in rupees.", iconSet: Feather, icon: "map-pin" },
];

const App = () => {
  const router = useRouter();
  const { token } = useAuth();
  const styles = useMemo(() => createStyles(), []);

  const goRegister = () => router.push("/(auth)/register");

  if (token) return <Redirect href="/(tabs)/dashboard" />;

  return (
    <SafeAreaView style={styles.safe}>
      {/* Sticky Header */}
      <View style={styles.header}>
        <Text style={styles.logo}>FinGuard</Text>
        <Pressable
          style={styles.helpBtn}
          onPress={() => router.push("/(auth)/login")}
          android_ripple={{ color: GREEN + "22" }}
          hitSlop={8}
        >
          <Feather name="log-in" size={18} color={TEXT} />
          <Text style={styles.helpText}>Log in</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <View style={styles.hero}>
          <Text style={styles.kicker}>Budgeting for Sri Lanka</Text>
          <Text style={styles.title}>
            Smarter{"\n"}
            <Text style={styles.titleAccent}>Financial Future</Text>
          </Text>
          <Text style={styles.subtitle}>
            Record what you earn and spend, set limits, and see where your money goes.
          </Text>

          <View style={styles.ctaRow}>
            <PrimaryButton label="Create an account" onPress={goRegister} />
            <GhostButton label="I have an account" onPress={() => router.push("/(auth)/login")} />
          </View>

          {/* Compact hero card */}
          <View style={styles.heroCard}>
            <View style={styles.moneyCircle}>
              <Text style={{ fontSize: 30 }}>💰</Text>
            </View>
            <View>
              <Text style={styles.heroCardTitle}>Smart Dashboard</Text>
              <Text style={styles.heroCardSub}>Your month at a glance</Text>
            </View>
            <View style={styles.pillOk}>
              <View style={styles.pip} />
              <Text style={styles.pillOkText}>On track</Text>
            </View>
          </View>
        </View>

        {/* Features (horizontal) */}
        <Section title="Why FinGuard?">
          <FlatList
            data={FEATURES}
            horizontal
            keyExtractor={(item, i) => item.title + i}
            contentContainerStyle={{ paddingHorizontal: 16 }}
            ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item }) => (
              <FeatureCard
                title={item.title}
                text={item.text}
                iconSet={item.iconSet}
                iconName={item.icon}
              />
            )}
          />
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
};

/* ---------------- Reusable bits ---------------- */

const Section = ({ title, subtitle, children }) => {
  const styles = useMemo(() => createStyles(), []);
  return (
    <View style={styles.section}>
      {!!title && <Text style={styles.sectionTitle}>{title}</Text>}
      {!!subtitle && <Text style={styles.sectionSubtitle}>{subtitle}</Text>}
      {children}
    </View>
  );
};

const PrimaryButton = ({ label, onPress }) => {
  const styles = useMemo(() => createStyles(), []);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.92, transform: [{ scale: 0.98 }] }]}
      android_ripple={{ color: GREEN + "22" }}
    >
      <Text style={styles.primaryBtnText}>{label}</Text>
    </Pressable>
  );
};

const GhostButton = ({ label, onPress }) => {
  const styles = useMemo(() => createStyles(), []);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.92, transform: [{ scale: 0.98 }] }]} >
      <Text style={styles.secondaryBtnText}>{label}</Text>
    </Pressable>
  );
};

const FeatureCard = ({ title, text, iconSet = Feather, iconName = "star", iconColor = GREEN, iconSize = 34 }) => {
  const styles = useMemo(() => createStyles(), []);
  const IconComp = iconSet;

  return (
    <View style={styles.featureCard}>
      <View style={styles.featureIconWrap}>
        <IconComp name={iconName} size={iconSize} color={iconColor} />
      </View>
      <Text style={styles.featureTitle}>{title}</Text>
      <Text style={styles.featureText}>{text}</Text>
    </View>
  );
};

/* ---------------- Styles ---------------- */
function createStyles() {
  const CARD_W = Math.min(width * 0.78, 320);
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: BG_DARK},
    header: {
      backgroundColor: "#12122a",
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: BORDER,
      paddingTop: Platform.OS === "ios" ? 8 : 0,
      paddingHorizontal: 16,
      paddingBottom: 10,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    logo: { color: GREEN, fontSize: 22, fontWeight: "800" },
    helpBtn: {
      flexDirection: "row",
      gap: 6,
      alignItems: "center",
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: "#1f2430",
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: "#2B2F36",
    },
    helpText: { color: TEXT, fontWeight: "600", fontSize: 12 },
    scrollContent: { paddingBottom: 24 },
    hero: { paddingHorizontal: 16, paddingTop: 18 },
    kicker: {
      alignSelf: "flex-start",
      color: "#C7F9D3",
      backgroundColor: "rgba(74,222,128,0.12)",
      borderColor: GREEN + "55",
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      fontSize: 12,
      fontWeight: "700",
      marginBottom: 10,
    },
    title: { color: TEXT, fontSize: 30, fontWeight: "900", lineHeight: 34 },
    titleAccent: { color: GREEN },
    subtitle: { color: MUTED, marginTop: 10, lineHeight: 22, fontSize: 14.5, marginRight: 4 },
    ctaRow: { marginTop: 16, gap: 10 },
    primaryBtn: {
      backgroundColor: GREEN, paddingVertical: 14, borderRadius: 14, alignItems: "center",
      shadowColor: GREEN, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 7, elevation: 6,
    },
    primaryBtnText: { color: BG_DARK, fontWeight: "800" },
    secondaryBtn: { borderWidth: 2, borderColor: GREEN, paddingVertical: 12, borderRadius: 14, alignItems: "center", backgroundColor: "transparent" },
    secondaryBtnText: { color: GREEN, fontWeight: "700" },
    heroCard: {
      marginTop: 16, backgroundColor: "#121e25", borderColor: "#20323e", borderWidth: 1,
      borderRadius: 16, padding: 14, flexDirection: "row", alignItems: "center", gap: 12,
    },
    moneyCircle: { width: 54, height: 54, borderRadius: 27, backgroundColor: GREEN, alignItems: "center", justifyContent: "center" },
    heroCardTitle: { color: "#C7F9D3", fontWeight: "800", fontSize: 16 },
    heroCardSub: { color: "#B7D9C2", fontSize: 12 },
    pillOk: {
      marginLeft: "auto", backgroundColor: "rgba(74,222,128,0.14)", borderColor: GREEN + "66",
      borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, flexDirection: "row", alignItems: "center", gap: 6,
    },
    pip: { width: 6, height: 6, borderRadius: 3, backgroundColor: GREEN },
    pillOkText: { color: "#D1FADF", fontWeight: "700", fontSize: 12 },
    section: { paddingTop: 22 },
    sectionTitle: { color: TEXT, fontSize: 20, fontWeight: "800", paddingHorizontal: 16, marginBottom: 6 },
    sectionSubtitle: { color: MUTED, fontSize: 13, paddingHorizontal: 16, marginBottom: 10 },
    featureCard: { width: CARD_W, backgroundColor: CARD_DARK, borderWidth: 1, borderColor: BORDER, borderRadius: 18, padding: 16 },
    featureIconWrap: {
      width: 72, height: 72, borderRadius: 16, backgroundColor: "rgba(74,222,128,0.15)",
      alignItems: "center", justifyContent: "center", alignSelf: "flex-start", marginBottom: 8,
    },
    featureTitle: { color: TEXT, fontWeight: "800", fontSize: 18, marginTop: 4 },
    featureText: { color: MUTED, marginTop: 4, fontSize: 13, lineHeight: 18 },
  });
}

export default App;
