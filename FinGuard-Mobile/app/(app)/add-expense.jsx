import React from "react";
import TransactionForm from "@/components/TransactionForm";
import { EXPENSE_CATEGORIES } from "@/constants/Categories";

export default function AddExpense() {
  return (
    <TransactionForm
      type="expense"
      title="Add Expense"
      subtitle="Record a new expense"
      categories={EXPENSE_CATEGORIES}
      accent="#ef4444"
    />
  );
}
