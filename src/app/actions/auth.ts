"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, supabaseConfigured } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function read(form: FormData) {
  return { email: String(form.get("email") ?? "").trim().toLowerCase(), password: String(form.get("password") ?? "") };
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  if (!supabaseConfigured()) return { error: "Accounts are not set up on this server yet." };
  const { email, password } = read(form);
  if (!EMAIL.test(email) || !password) return { error: "Enter your email and password." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Email or password is incorrect, or the email is not confirmed yet." };
  redirect("/workspace");
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  if (!supabaseConfigured()) return { error: "Accounts are not set up on this server yet." };
  const { email, password } = read(form);
  if (!EMAIL.test(email)) return { error: "Enter a valid email." };
  if (password.length < 10) return { error: "Use a password of at least 10 characters." };
  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${origin}/auth/confirm` } });
  if (error) return { error: error.message };
  if (data.session) redirect("/workspace");
  return { message: "Check your email to confirm your account, then sign in." };
}

export async function signOut() {
  if (supabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
