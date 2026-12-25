import React from "react";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

const TABS = [
  { name: "dashboard", title: "Dashboard", icon: "space-dashboard" },
  { name: "transactions", title: "Transactions", icon: "receipt-long" },
  { name: "budget", title: "Budget", icon: "account-balance-wallet" },
  { name: "menu", title: "Menu", icon: "menu" },
];

// The tab that opens first
export const unstable_settings = { anchor: "dashboard" };

export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();

  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        headerShown: false,
        // The standard height cuts off the labels
        tabBarStyle: { backgroundColor: "#000000", borderTopColor: "transparent", height: 58 + bottom },
        tabBarActiveTintColor: "#FFFFFF",
        tabBarInactiveTintColor: "#AAAAAA",
      }}
    >
      {TABS.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{ title, tabBarIcon: ({ color }) => <MaterialIcons size={26} name={icon} color={color} /> }}
        />
      ))}
    </Tabs>
  );
}
