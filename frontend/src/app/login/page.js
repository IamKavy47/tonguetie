"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthCard from "@/components/AuthCard";
import { api, setToken } from "@/lib/api";
import { useSubmit } from "@/lib/useSubmit";

export default function Login() {
  const router = useRouter();
  const { busy, error, onSubmit } = useSubmit(async (fields) => {
    setToken((await api("/auth/login", { json: fields })).token);
    router.replace("/coach");
  });
  return (
    <AuthCard busy={busy} title="Log in and get roasted." error={error} onSubmit={onSubmit}
      footer={<><Link className="link" href="/register">New here? Create an account</Link><Link className="link" href="/forgot-password">Forgot password?</Link></>}>
      <input className="field" name="email" type="email" placeholder="Email" autoComplete="email" required />
      <input className="field" name="password" type="password" placeholder="Password" autoComplete="current-password" required />
      <button className="btn" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
    </AuthCard>
  );
}
