"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AuthCard from "@/components/AuthCard";
import { api, setToken } from "@/lib/api";
import { useSubmit } from "@/lib/useSubmit";

export default function Verify() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  useEffect(() => setEmail(sessionStorage.getItem("tt_email") || ""), []);
  const { busy, error, onSubmit } = useSubmit(async (fields) => {
    setToken((await api("/auth/verify-otp", { json: fields })).token);
    router.replace("/settings");
  });
  return (
    <AuthCard busy={busy} title="Enter the 6-digit code we emailed you, plus your password." error={error} onSubmit={onSubmit}
      footer={<Link className="link" href="/register">No code? Register again</Link>}>
      <input className="field" name="email" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className="field text-center text-2xl tracking-[0.4em]" name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} aria-label="6-digit code" required />
      <input className="field" name="password" type="password" placeholder="Password" autoComplete="current-password" required />
      <button className="btn" disabled={busy}>Verify</button>
    </AuthCard>
  );
}
