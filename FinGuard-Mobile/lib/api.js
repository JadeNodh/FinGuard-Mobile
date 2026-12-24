import Constants from "expo-constants";

const PORT = 4000;

function findApiBase() {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (fromEnv) return fromEnv.endsWith("/api") ? fromEnv : `${fromEnv}/api`;

  // In development Expo knows the address of the computer running it, which is
  // where the server runs too. This works on real phones as well as emulators.
  const host = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost";
  return `http://${host}:${PORT}/api`;
}

export const API_BASE = findApiBase();
const TIMEOUT_MS = 15000;

// Set by AuthContext, so an expired login sends the user back to the start
let onSessionEnded = () => {};
export const setSessionEndedHandler = (handler) => {
  onSessionEnded = handler;
};

async function request(path, { method = "GET", body, token, timeout = TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let res, data;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
      signal: controller.signal,
    });
    data = await res.json();
  } catch {
    throw new Error("Cannot reach the server. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    if (res.status === 401 && token) onSessionEnded();
    throw new Error(data?.error || "Something went wrong. Please try again.");
  }
  return data;
}

export const register = (details) => request("/auth/register", { method: "POST", body: details });
export const login = (details) => request("/auth/login", { method: "POST", body: details });

export const getSummary = (token, month, year) =>
  request(`/summary?month=${month}&year=${year}`, { token });

export const getTransactions = (token, limit) => request(`/transactions?limit=${limit}`, { token });
export const addTransaction = (token, transaction) =>
  request("/transactions", { method: "POST", body: transaction, token });
export const getTransaction = (token, id) => request(`/transactions/${id}`, { token });
export const updateTransaction = (token, id, transaction) =>
  request(`/transactions/${id}`, { method: "PUT", body: transaction, token });
export const deleteTransaction = (token, id) => request(`/transactions/${id}`, { method: "DELETE", token });

export const saveBudget = (token, budget) => request("/budgets", { method: "POST", body: budget, token });
export const saveBudgets = (token, budgets, month, year) =>
  request("/budgets", { method: "PUT", body: { budgets, month, year }, token });
export const deleteBudget = (token, id) => request(`/budgets/${id}`, { method: "DELETE", token });

export const getGoal = (token) => request("/goal", { token });
export const saveGoal = (token, goal) => request("/goal", { method: "PUT", body: goal, token });

export const getPlan = (token, month, year) => request(`/plan?month=${month}&year=${year}`, { token });
// A language model writes this one, which can take a while
export const getPlanSummary = (token, month, year) =>
  request(`/plan/summary?month=${month}&year=${year}`, { token, timeout: 80000 });
