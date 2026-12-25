import { LABELS, Swap, tint } from "./FlagChips";
import PlushieTutor from "./PlushieTutor";
import { clock } from "@/lib/useRecorder";

const moodFor = (score) => (score >= 85 ? "celebrating" : score >= 65 ? "idle" : score >= 40 ? "roasting" : "flag");
const weight = (f) => (f.severity === "red" ? 2 : 0) + (f.repeat ? 1 : 0);

function Mistake({ flag }) {
  return (
    <li className="card">
      <p className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${tint(flag.severity)}`}>{LABELS[flag.type]} · {flag.severity} flag</span>
        {flag.timestamp != null && <span className="font-mono text-xs text-mute">~{clock(flag.timestamp)}</span>}
      </p>
      <Swap flag={flag} />
      {flag.repeat && <p className="mt-2 text-sm font-extrabold text-coral">Repeat offence: seen {flag.times_before}× before</p>}
      <details className="mt-2 text-sm text-mute">
        <summary className="cursor-pointer font-bold">Why?</summary>
        <p className="mt-1">{flag.why_it_sounds_wrong}</p>
      </details>
    </li>
  );
}

/** The post-session scorecard, also used by the public share page. */
export default function RoastCard({ card }) {
  const ranked = [...card.flags].sort((a, b) => weight(b) - weight(a));
  const rest = ranked.slice(3);
  return (
    <section className="rise space-y-4">
      <div className="card text-center">
        <PlushieTutor mood={moodFor(card.score)} className="mx-auto w-40" />
        <p className="mt-2 text-6xl font-black text-coral">{card.score}<span className="text-xl text-mute">/100</span></p>
        <p className="mt-2 text-lg font-bold">{card.roast}</p>
        <p className="mt-4 rounded-2xl bg-sand px-4 py-3 text-sm"><b>Practise next:</b> {card.top_tip}</p>
      </div>
      {ranked.length === 0 && <p className="card text-center font-bold text-leaf">No flags. Suspiciously good.</p>}
      <ul className="space-y-3">{ranked.slice(0, 3).map((f, i) => <Mistake key={i} flag={f} />)}</ul>
      {rest.length > 0 && (
        <details>
          <summary className="soft block cursor-pointer list-none text-center">{rest.length} more</summary>
          <ul className="mt-3 space-y-3">{rest.map((f, i) => <Mistake key={i} flag={f} />)}</ul>
        </details>
      )}
    </section>
  );
}
