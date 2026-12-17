import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { QuantumLab } from "./quantum-lab";

export const metadata: Metadata = { title: "Quantum Lab" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="QuantForge Quantum Lab"
        sub="Experimental research. Portfolio selection is written as a QUBO and solved several ways, always next to classical benchmarks on the same data and constraints."
      />
      <QuantumLab />
    </>
  );
}
