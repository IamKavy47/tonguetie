"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import PlushieTutor from "@/components/PlushieTutor";
import RoastCard from "@/components/RoastCard";
import { api } from "@/lib/api";

export default function Shared() {
  const { token } = useParams();
  const [card, setCard] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api(`/share/${encodeURIComponent(token)}`).then(setCard).catch((e) => setError(e.message)); }, [token]);
  return (
    <main className="mx-auto max-w-md space-y-4 px-5 py-6">
      <p className="text-center text-2xl font-black">Tongue<span className="text-coral">Tie</span></p>
      {card ? <RoastCard card={card} /> : (
        <div className="py-10 text-center">
          <PlushieTutor mood={error ? "flag" : "thinking"} className="mx-auto w-48" />
          <p className="mt-4 text-mute">{error || "Loading…"}</p>
        </div>
      )}
      <Link href="/register" className="btn block text-center">Get your own roast</Link>
    </main>
  );
}
