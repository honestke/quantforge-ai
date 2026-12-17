import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { Journal } from "./journal";

export const metadata: Metadata = { title: "Journal" };

export default function Page() {
  return (
    <>
      <PageHeader title="Journal" sub="Every trade from your replay sessions, with your notes and tags, and what the numbers say about your strategy." />
      <Journal />
    </>
  );
}
