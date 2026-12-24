// app/(auth)/_layout.jsx
import React from "react";
import { Stack } from "expo-router";

export default function AuthLayout() {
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
          name="login"
          options={{
            title: "Login",
          }}
        />
        <Stack.Screen
          name="register"
          options={{
            title: "Register",
          }}
        />
      </Stack>
  );
}
