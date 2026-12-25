"use client";
import { useRef, useState } from "react";
import PlushieTutor from "@/components/PlushieTutor";
import RoastCard from "@/components/RoastCard";
import { api, formData } from "@/lib/api";
import { clock, MAX_BYTES, useRecorder } from "@/lib/useRecorder";

export default function Shadow() {
  const [result, setResult] = useState(null);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const clip = useRef(null);
  const [canRetry, setCanRetry] = useState(false);
  const sessionId = useRef("");

  async function analyze(input) {
    setBusy(true);
    setError("");
    try {
      const data = await api("/sessions/shadow-analyze", { form: formData(input) });
      setResult(data);
      setText(data.transcript);
      if (data.session_id !== sessionId.current) setLink("");
      sessionId.current = data.session_id;
      setCanRetry(false);
    } catch (e) {
      setError(e.message);
      setCanRetry(Boolean(input.audio));
      if (e.status === 422 || e.status === 415) setTyping(true);
    } finally {
      setBusy(false);
    }
  }

  const MAX_SECONDS = 300;
  const { recording, seconds, size, start, stop } = useRecorder((blob) => { clip.current = blob; analyze({ audio: blob }); }, MAX_SECONDS);

  async function toggle() {
    if (recording) return stop();
    setResult(null);
    setError("");
    try {
      await start();
    } catch {
      setTyping(true);
      setError("Microphone unavailable. Paste or type what you said.");
    }
  }

  async function share() {
    try {
      const { token } = await api(`/sessions/${result.session_id}/share`, { method: "POST" });
      const url = `${window.location.origin}/share/${token}`;
      setLink(url);
      if (navigator.share) await navigator.share({ title: `TongueTie score: ${result.score}/100`, url });
      else await navigator.clipboard.writeText(url);
    } catch (e) {
      if (e.name !== "AbortError") setError("Couldn't share automatically. Copy the link below.");
    }
  }

  async function unshare() {
    try {
      await api(`/sessions/${result.session_id}/share`, { method: "DELETE" });
      setLink("");
    } catch (e) {
      setError(e.message);
    }
  }

  // The ring fills with whichever limit is closer: time, or upload size.
  const used = Math.min(1, Math.max(seconds / MAX_SECONDS, size / MAX_BYTES));
  const showResult = result && !recording && !busy;

  const textBox = (
    <div className="space-y-2">
      <label htmlFor="t" className="sr-only">{result ? "Transcript" : "What you said"}</label>
      <textarea id="t" className="field min-h-32" value={text} onChange={(e) => setText(e.target.value)} maxLength={8000}
        placeholder="Type or paste what you said" />
      <button className="soft w-full" disabled={busy || !text.trim()}
        onClick={() => analyze({ transcript: text, session_id: result?.session_id })}>
        {result ? "Re-analyze my edits" : "Analyze text"}
      </button>
    </div>
  );

  return (
    <main className="flex flex-1 flex-col pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <h1 className="sr-only">Shadow Listener</h1>
      {!showResult && (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 py-4 text-center">
          <div className="relative grid w-[min(82vw,44dvh,20rem)] place-items-center">
            <svg viewBox="0 0 100 100" className="w-full -rotate-90" role="progressbar" aria-label="Recording limit used"
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used * 100)}>
              <circle cx="50" cy="50" r="47" fill="none" strokeWidth="3" className="stroke-sand" />
              <circle cx="50" cy="50" r="47" fill="none" strokeWidth="3" strokeLinecap="round" pathLength="100"
                strokeDasharray="100" strokeDashoffset={100 - used * 100}
                className={used > 0.85 ? "stroke-coral" : "stroke-leaf"} opacity={used ? 1 : 0} />
            </svg>
            <PlushieTutor mood={busy ? "thinking" : recording ? "listening" : "idle"} className="absolute w-[72%]" />
          </div>
          <p className="text-4xl font-black tabular-nums" role="timer">{clock(seconds)}</p>
          <p className="max-w-64 text-sm text-mute">
            {busy ? "Going through it line by line…"
              : recording ? (used > 0.85 ? "Nearly full. I'll stop and analyze for you." : "I'm all ears. I won't interrupt.")
              : "Talk for up to 5 minutes. Only record people who agreed to it."}
          </p>
        </div>
      )}

      {error && <p role="alert" className="mb-3 text-center text-sm font-bold text-coral">{error}</p>}

      {!showResult ? (
        <div className="space-y-3 text-center">
          {canRetry && !busy && !recording && <button className="soft w-full" onClick={() => analyze({ audio: clip.current })}>Retry the same recording</button>}
          {typing && !recording && textBox}
          <button onClick={toggle} disabled={busy} className={`btn w-full text-lg ${recording ? "!bg-leaf" : ""}`}>
            {recording ? "Stop & Analyze" : "Record"}
          </button>
          {!recording && <button onClick={() => setTyping(!typing)} className="link">{typing ? "Hide text box" : "Type instead"}</button>}
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <RoastCard card={result} />
          {!result.memory_ok && <p className="text-center text-xs text-mute">Mistake memory was offline, so repeats may be missing.</p>}

          <div className="card space-y-3">
            <button role="switch" aria-checked={Boolean(link)} onClick={link ? unshare : share}
              className="flex w-full items-center justify-between gap-3 text-left">
              <span>
                <span className="block font-extrabold">Share this roast</span>
                <span className="block text-sm text-mute">Anyone with the link sees your score and quoted mistakes.</span>
              </span>
              <span aria-hidden className={`flex h-8 w-14 shrink-0 rounded-full p-1 ${link ? "justify-end bg-leaf" : "bg-sand"}`}>
                <span className="h-6 w-6 rounded-full bg-white shadow" />
              </span>
            </button>
            {link && <input className="field text-sm" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Share link" />}
          </div>

          <details className="card">
            <summary className="cursor-pointer font-extrabold">Did I mishear? Fix the transcript</summary>
            <div className="mt-3">{textBox}</div>
          </details>
          <button onClick={toggle} className="btn w-full">Record again</button>
        </div>
      )}
    </main>
  );
}
