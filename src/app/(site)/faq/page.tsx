import type { Metadata } from "next";
import { CtaBand, PageHero } from "@/components/site";
import { FAQ } from "@/lib/site-content";

export const metadata: Metadata = { title: "FAQ" };

export default function Page() {
  return (
    <>
      <PageHero eyebrow="FAQ" title="Questions, answered straight" sub="What works today, what is coming, and how we keep your money and your results safe." />
      <div className="mx-auto max-w-3xl divide-y divide-line px-5 py-12">
        {FAQ.map((f) => (
          <details key={f.q} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
              {f.q}<span className="text-muted transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-muted">{f.a}</p>
          </details>
        ))}
      </div>
      <CtaBand />
    </>
  );
}
