import type { Metadata } from "next";
import Link from "next/link";
import { CtaBand, PageHero, StatusPill } from "@/components/site";
import { FEATURES } from "@/lib/site-content";

export const metadata: Metadata = { title: "Features" };

export default function Page() {
  return (
    <>
      <PageHero eyebrow="Features" title="Everything you need to test an idea properly" sub="Each module is labelled with its real status: live, partly live, or coming." />
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-14">
        {FEATURES.map((f) => (
          <section key={f.id} id={f.id} className="scroll-mt-20 rounded-xl border border-line bg-panel p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl font-semibold tracking-tight">{f.name}</h2>
              <StatusPill status={f.status} />
            </div>
            <p className="mt-1 text-muted">{f.tagline}</p>
            <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              {f.points.map((p) => <li key={p} className="flex gap-2"><span className="text-accent">✓</span>{p}</li>)}
            </ul>
            {f.status !== "planned" && <Link href={f.href} className="mt-5 inline-block text-sm text-accent-2 hover:underline">Try it in the app →</Link>}
          </section>
        ))}
      </div>
      <CtaBand />
    </>
  );
}
