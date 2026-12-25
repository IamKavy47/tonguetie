"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import AuthCard from "@/components/AuthCard";
import { api } from "@/lib/api";
import { useSubmit } from "@/lib/useSubmit";

export default function ForgotPassword() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, error, onSubmit } = useSubmit(async (fields) => {
    if (!sent) {
      await api("/auth/forgot-password", { json: { email } });
      setSent(true);
    } else {
      await api("/auth/reset-password", { json: { email, ...fields } });
      router.replace("/login");
    }
  });
  return (
    <AuthCard busy={busy} title="Reset your password." error={error} onSubmit={onSubmit}
      note={sent ? "If that account exists, a code is on its way." : ""}
      footer={<Link className="link" href="/login">Back to log in</Link>}>
      <input className="field" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} readOnly={sent} required />
      {sent && <>
        <input className="field" name="otp" inputMode="numeric" placeholder="6-digit code" pattern="\d{6}" maxLength={6} required />
        <input className="field" name="new_password" type="password" placeholder="New password (8+ characters)" autoComplete="new-password" minLength={8} required />
      </>}
      <button className="btn" disabled={busy}>{sent ? "Set new password" : "Email me a code"}</button>
    </AuthCard>
  );
}
