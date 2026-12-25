"use client";
import { useEffect, useRef, useState } from "react";

export const LABELS = { grammar: "Grammar", textbook_phrasing: "Textbook Phrasing", filler_word: "Filler Word", tone: "Tone" };
export const tint = (severity) => (severity === "red" ? "bg-[#ffe1dc] text-[#962516]" : "bg-[#ffedc2] text-[#704a00]");

/** "You said → Say this instead" for one flag. */
export function Swap({ flag }) {
  return (
    <>
      <p className="text-xs font-bold uppercase tracking-wide text-mute">You said</p>
      <p className="break-words text-lg font-bold">“{flag.exact_quote}”</p>
      <p className="mt-2 text-xs font-bold uppercase tracking-wide text-leaf"><span aria-hidden>↓ </span>Say this instead</p>
      <p className="break-words text-lg font-bold text-leaf">{flag.natural_fix}</p>
    </>
  );
}

/** Compact chips; tap one to open its fix. */
export default function FlagChips({ flags }) {
  const [open, setOpen] = useState(null);
  const detail = useRef(null);
  // On small phones, bring the opened fix clear of the bottom dock.
  useEffect(() => { detail.current?.scrollIntoView({ block: "nearest" }); }, [open]);
  if (!flags?.length) return null;
  const flag = flags[open];
  return (
    <div className="w-full">
      <div className="flex flex-wrap justify-center gap-2">
        {flags.map((f, i) => (
          <button key={i} onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}
            style={{ animationDelay: `${i * 100}ms` }}
            className={`rise rounded-full px-3.5 py-1.5 text-xs font-extrabold ${tint(f.severity)} ${open === i ? "ring-2 ring-current" : ""}`}>
            <span aria-hidden>{f.severity === "red" ? "● " : "▲ "}</span>{LABELS[f.type]}
            <span className="sr-only">, {f.severity} flag</span>
          </button>
        ))}
      </div>
      {flag && (
        <div ref={detail} className="card rise mt-3 scroll-mb-44 text-left">
          <Swap flag={flag} />
          <p className="mt-2 text-sm text-mute">{flag.why_it_sounds_wrong}</p>
        </div>
      )}
    </div>
  );
}
