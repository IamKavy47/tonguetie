"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getToken } from "@/lib/api";

const TABS = [["/coach", "Coach"], ["/shadow", "Shadow"]];

/** Signed-in shell. The redirect is a convenience; the API enforces auth. */
export default function AppLayout({ children }) {
  const router = useRouter();
  const path = usePathname();
  const [ready, setReady] = useState(false);
  useEffect(() => { getToken() ? setReady(true) : router.replace("/login"); }, [router]);
  if (!ready) return null;
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))]">
      <nav className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center">
        <span />
        <div className="flex justify-self-center rounded-full bg-sand p-1">
          {TABS.map(([href, label]) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
              className={`rounded-full px-5 py-2 text-sm font-extrabold ${path === href ? "bg-paper shadow-soft" : "text-mute"}`}>
              {label}
            </Link>
          ))}
        </div>
        <Link href="/settings" aria-label="Settings" aria-current={path === "/settings" ? "page" : undefined}
          className={`grid h-11 w-11 place-items-center rounded-full ${path === "/settings" ? "bg-paper shadow-soft" : ""}`}>
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" />
          </svg>
        </Link>
      </nav>
      {children}
    </div>
  );
}
