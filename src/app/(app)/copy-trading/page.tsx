import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { CopySizing } from "./copy-sizing";

export const metadata: Metadata = { title: "Copy Trading" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Copy Trading"
        sub="Follow strategy providers on your own connected account. Copied trades are sized by your settings and your risk limits, never by the provider's position size."
      />
      <CopySizing />
    </>
  );
}
