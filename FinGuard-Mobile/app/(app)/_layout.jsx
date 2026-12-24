import { Stack } from "expo-router";

export default function AppLayout() {
  return (
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: "#0f0f23" },
          headerTintColor: "#ffffff",
          headerTitleStyle: { fontWeight: "700" },
          headerShadowVisible: false,
          title: "", // default empty; each screen sets its own title below
        }}
      >
        <Stack.Screen
          name="add-expense"
          options={{
            title: "Expense",
          }}
        />
        <Stack.Screen
          name="add-income"
          options={{
            title: "Income",
          }}
        />
        <Stack.Screen name="edit-transaction" options={{ title: "Edit" }} />
        <Stack.Screen name="plan" options={{ title: "AI Plan" }} />
      </Stack>
  );
}
