/** Fixed ids so subscriptions and bills never depend on the categories screen. */
export const DEFAULT_CATEGORIES = [
  {
    id: "entertainment",
    name: "Entertainment",
    color: "#8b5cf6",
    icon: "film",
  },
  { id: "housing", name: "Housing", color: "#0ea5e9", icon: "home" },
  { id: "utilities", name: "Utilities", color: "#f59e0b", icon: "bolt" },
  { id: "food", name: "Food", color: "#22c55e", icon: "utensils" },
  { id: "transport", name: "Transport", color: "#ef4444", icon: "car" },
  { id: "health", name: "Health", color: "#ec4899", icon: "heart" },
  { id: "insurance", name: "Insurance", color: "#64748b", icon: "shield" },
  { id: "education", name: "Education", color: "#14b8a6", icon: "book" },
  { id: "shopping", name: "Shopping", color: "#f97316", icon: "bag" },
  { id: "other", name: "Other", color: "#a3a3a3", icon: "tag" },
] as const;

export const DEFAULT_CATEGORY_IDS: string[] = DEFAULT_CATEGORIES.map(
  (c) => c.id,
);
