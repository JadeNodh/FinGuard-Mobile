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
