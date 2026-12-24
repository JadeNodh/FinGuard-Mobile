import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setSessionEndedHandler } from "@/lib/api";

const STORAGE_KEY = "finguard-session";
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState(null); // { token, user }

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => saved && setSession(JSON.parse(saved)))
      .catch((e) => console.warn("Could not read the saved login:", e))
      .finally(() => setReady(true));
  }, []);

  const signIn = useCallback(async ({ token, user }) => {
    setSession({ token, user });
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ token, user }));
  }, []);

  const signOut = useCallback(async () => {
    setSession(null);
    await AsyncStorage.removeItem(STORAGE_KEY);
  }, []);

  useEffect(() => setSessionEndedHandler(signOut), [signOut]);

  const value = useMemo(
    () => ({ ready, token: session?.token ?? null, user: session?.user ?? null, signIn, signOut }),
    [ready, session, signIn, signOut]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
