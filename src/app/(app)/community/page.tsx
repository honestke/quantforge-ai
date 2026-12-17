import type { Metadata } from "next";
import { PlannedModule } from "@/components/planned-module";

export const metadata: Metadata = { title: "Community" };

export default function Page() {
  return (
    <PlannedModule
      title="QuantForge Community"
      phase={4}
      intro="Forum and social network for traders, developers and quantitative researchers."
      sections={[
        { name: "Trading discussions", items: ["Forex", "Futures", "Stocks", "Crypto", "Commodities", "Algorithmic trading", "Quant research", "Psychology", "Risk management"] },
        { name: "Strategy discussions", items: ["Strategy ideas", "Technical analysis", "Pine Script", "Python algorithms", "Backtest experiments", "Forward-test updates", "Robot development"] },
        { name: "Developer community", items: ["Code discussions", "Script reviews", "Feature requests", "Bug reports", "Open-source projects", "Collaboration"] },
        { name: "Education", items: ["Tutorials", "Research papers", "Guides", "System development", "Quant finance"] },
        { name: "Social features", items: ["Comments & replies", "Reactions", "Bookmarks", "Following", "Notifications", "Public & private groups", "Moderation & reporting"] },
      ]}
      backend={["Postgres schema: users, groups, threads, posts, reactions, follows", "Auth & roles (member, moderator, admin)", "Notification fan-out", "Moderation queue and audit log", "Full-text search"]}
    />
  );
}
