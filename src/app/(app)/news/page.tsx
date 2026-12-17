import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { NewsCentre } from "./news-centre";

export const metadata: Metadata = { title: "News & Calendar" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Market News & Economic Calendar"
        sub="Economic events with impact, forecast, actual and surprise, shown in your timezone. Calendar feeds plug in through licensed APIs only."
      />
      <NewsCentre />
    </>
  );
}
