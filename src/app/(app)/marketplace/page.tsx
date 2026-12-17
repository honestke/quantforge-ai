import type { Metadata } from "next";
import { PlannedModule } from "@/components/planned-module";

export const metadata: Metadata = { title: "Marketplace" };

export default function Page() {
  return (
    <PlannedModule
      title="Strategy & Tool Marketplace"
      phase={4}
      intro="Developers publish free or paid indicators, robots, strategies and tools, with licensing and verified performance."
      sections={[
        { name: "Product categories", items: ["Pine Script indicators & strategies", "MT5 / MT4 Expert Advisors", "Python bots", "Algorithms & scanners", "Risk tools & dashboards", "AI assistants", "Datasets & education"] },
        { name: "Listing", items: ["Developer profile", "Platforms, instruments, timeframes", "Screenshots & docs", "Version history", "Pricing & licence terms", "Reviews & support", "Verified performance (evidence-labelled)"] },
        { name: "Pricing models", items: ["Free", "One-time purchase", "Monthly / annual subscription", "Private licensing", "Freemium with premium features"] },
        { name: "Protection", items: ["Licence keys bound to accounts", "Source code never exposed unless the seller chooses", "Refunds per published policy", "Developer revenue reports"] },
      ]}
      backend={["Payments provider with marketplace payouts", "Licence service (issue, verify, revoke)", "Encrypted file storage for downloads", "Tax and invoicing", "Review moderation"]}
    />
  );
}
