import React from "react";
import TransactionForm from "@/components/TransactionForm";
import { INCOME_CATEGORIES } from "@/constants/Categories";

export default function AddIncome() {
  return (
    <TransactionForm
      type="income"
      title="Add Income"
      subtitle="Track a new earning"
      categories={INCOME_CATEGORIES}
      accent="#10b981"
    />
  );
}
