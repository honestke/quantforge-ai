import { Badge, Card, Notice, PageHeader } from "./ui";

export function PlannedModule({ title, phase, intro, sections, backend }: { title: string; phase: number; intro: string; sections: { name: string; items: string[] }[]; backend: string[] }) {
  return (
    <div className="space-y-4">
      <PageHeader title={title} sub={intro} badge={<Badge color="amber">Planned · phase {phase}</Badge>} />
      <Notice>This module is not built yet. It needs the database, accounts and payments services listed below; the page shows its scope instead of a non-working interface.</Notice>
      <div className="grid gap-4 md:grid-cols-2">
        {sections.map((s) => (
          <Card key={s.name} title={s.name}>
            <ul className="list-disc pl-4 text-sm text-muted space-y-0.5">{s.items.map((i) => <li key={i}>{i}</li>)}</ul>
          </Card>
        ))}
        <Card title="Backend required">
          <ul className="list-disc pl-4 text-sm text-muted space-y-0.5">{backend.map((i) => <li key={i}>{i}</li>)}</ul>
        </Card>
      </div>
    </div>
  );
}
