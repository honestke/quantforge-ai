export interface Plan {
  id: "free" | "pro" | "quant";
  name: string;
  priceMonthly: number;
  features: string[];
  backtestsPerDay: number;
}

/** Planned plans. Payments are not switched on yet. */
export const PLANS: Plan[] = [
  { id: "free", name: "Free", priceMonthly: 0, features: ["Backtesting on real data", "All built-in strategies", "Save up to 10 backtests"], backtestsPerDay: 20 },
  { id: "pro", name: "Pro", priceMonthly: 29, features: ["Everything in Free", "Optimisation and walk-forward", "Unlimited saved backtests", "Chart replay and journal (coming)"], backtestsPerDay: 500 },
  { id: "quant", name: "Quant", priceMonthly: 79, features: ["Everything in Pro", "Your own Pine Script strategies (coming)", "Longer history", "Priority support"], backtestsPerDay: 5000 },
];
