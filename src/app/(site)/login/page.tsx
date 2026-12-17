import type { Metadata } from "next";
import { Notice, PageHeader } from "@/components/ui";
import { supabaseConfigured } from "@/lib/supabase/server";
import { AuthForms } from "./auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return (
    <div className="max-w-md">
      <PageHeader title="Sign in" sub="An account lets you save backtests and come back to them." />
      {supabaseConfigured() ? (
        <AuthForms />
      ) : (
        <Notice>Accounts are not set up on this server yet. The administrator needs to add the Supabase settings (see docs/ACCOUNTS.md). Everything else works without signing in.</Notice>
      )}
    </div>
  );
}
