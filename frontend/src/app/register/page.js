"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthCard from "@/components/AuthCard";
import { api } from "@/lib/api";
import { useSubmit } from "@/lib/useSubmit";

export default function Register() {
  const router = useRouter();
  const { busy, error, onSubmit } = useSubmit(async (fields) => {
    await api("/auth/register", { json: fields });
    sessionStorage.setItem("tt_email", fields.email);
    router.push("/verify");
  });
  return (
    <AuthCard busy={busy} title="Create your account." error={error} onSubmit={onSubmit}
      footer={<Link className="link" href="/login">Already registered? Log in</Link>}>
      <input className="field" name="display_name" placeholder="What should I call you?" maxLength={50} required />
      <input className="field" name="email" type="email" placeholder="Email" autoComplete="email" required />
      <input className="field" name="password" type="password" placeholder="Password (8+ characters)" autoComplete="new-password" minLength={8} required />
      <button className="btn" disabled={busy}>{busy ? "Sending code…" : "Send me a code"}</button>
    </AuthCard>
  );
}
