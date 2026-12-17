export interface Plan {
  id: "free" | "pro" | "quant" | "developer" | "institutional";
  name: string;
  priceMonthly: number | null; // null = contact sales; admin-configurable
  features: string[];
  limits: { backtestsPerDay: number; robots: number; forwardTests: number };
}

/** Defaults only: administrators configure prices and limits. Excludes broker fees and marketplace purchases. */
export const PLANS: Plan[] = [
  { id: "free", name: "Free", priceMonthly: 0, features: ["Trading journal", "Limited backtesting", "Community access", "Free marketplace products"], limits: { backtestsPerDay: 10, robots: 0, forwardTests: 1 } },
  { id: "pro", name: "Pro", priceMonthly: 29, features: ["Advanced backtesting", "Pine Script development", "Optimisation & walk-forward", "Forward testing", "Advanced analytics"], limits: { backtestsPerDay: 200, robots: 1, forwardTests: 5 } },
  { id: "quant", name: "Quant", priceMonthly: 79, features: ["Multiple trading robots", "Advanced AI assistant", "Portfolio analytics", "Quantum Lab", "Higher compute limits"], limits: { backtestsPerDay: 2000, robots: 10, forwardTests: 25 } },
  { id: "developer", name: "Developer", priceMonthly: 49, features: ["Publish strategies & tools", "Paid listings", "Licence management", "Performance verification", "Developer analytics"], limits: { backtestsPerDay: 500, robots: 3, forwardTests: 10 } },
  { id: "institutional", name: "Institutional", priceMonthly: null, features: ["Team management", "API access", "Enterprise integrations", "Dedicated compute", "Custom research infrastructure"], limits: { backtestsPerDay: Infinity, robots: Infinity, forwardTests: Infinity } },
];
