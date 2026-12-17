import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { Robots } from "./robots";

export const metadata: Metadata = { title: "Robots & Risk" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Robots & Risk"
        sub="Every robot moves through backtest → forward test → paper → live, one explicit step at a time. Nothing promotes itself, and every order passes the risk engine first."
      />
      <Robots />
    </>
  );
}
