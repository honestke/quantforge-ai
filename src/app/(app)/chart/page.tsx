import type { Metadata } from "next";
import { ChartWorkspace } from "./workspace";

export const metadata: Metadata = { title: "Chart & Replay" };

export default function Page() {
  return <ChartWorkspace />;
}
