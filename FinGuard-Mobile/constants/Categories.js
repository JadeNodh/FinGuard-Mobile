export const EXPENSE_CATEGORIES = [
  "Food & Dining", "Groceries", "Transportation", "Entertainment", "Utilities",
  "Shopping", "Healthcare", "Education", "Travel", "Rent", "Insurance",
  "Phone & Internet", "Fuel", "Clothing", "Personal Care", "Home Maintenance",
  "Subscriptions", "Other Expenses",
];

export const INCOME_CATEGORIES = [
  "Salary", "Freelance", "Business Income", "Investment Returns", "Rental Income",
  "Bonus", "Commission", "Side Hustle", "Gift Money", "Refund", "Other Income",
];

const ICONS = {
  "Food & Dining": "🍽️", Groceries: "🛒", Transportation: "🚗", Entertainment: "🎮",
  Utilities: "⚡", Shopping: "🛍️", Healthcare: "🏥", Education: "📚", Travel: "✈️",
  Rent: "🏠", Insurance: "🛡️", "Phone & Internet": "📡", Fuel: "⛽", Clothing: "👕",
  "Personal Care": "🧴", "Home Maintenance": "🔧", Subscriptions: "📺",
};

export const categoryIcon = (category, type = "expense") =>
  ICONS[category] ?? (type === "income" ? "💰" : "💸");

const same = (a, b) => a.toLowerCase() === b.toLowerCase();

// "fuel" becomes "Fuel". Anything that is not on the list is kept as typed.
export const matchCategory = (text, categories) => categories.find((c) => same(c, text.trim())) ?? text.trim();

// "food" suggests "Food & Dining", so its spending counts towards that budget
export const suggestCategory = (text, categories) => {
  const typed = text.trim().toLowerCase();
  if (typed.length < 3 || categories.some((c) => same(c, typed))) return null;
  return categories.find((c) => c.toLowerCase().split(/[ &]+/).some((word) => word.startsWith(typed))) ?? null;
};
