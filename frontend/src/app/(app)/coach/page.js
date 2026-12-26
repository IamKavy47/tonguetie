"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import FlagChips from "@/components/FlagChips";
import PlushieTutor from "@/components/PlushieTutor";
import { api, formData } from "@/lib/api";
import { clock, useRecorder } from "@/lib/useRecorder";

// A tiny silent clip played during a tap lets iOS allow audio later.
const LOCALES = { english: "en-US", spanish: "es-ES", french: "fr-FR", german: "de-DE", hindi: "hi-IN", japanese: "ja-JP", korean: "ko-KR" };

function silentWav() {
  const bytes = new Uint8Array(844).fill(128);
  const view = new DataView(bytes.buffer);
  const tag = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  tag(0, "RIFF"); view.setUint32(4, 836, true); tag(8, "WAVE"); tag(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true); view.setUint32(28, 8000, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  tag(36, "data"); view.setUint32(40, 800, true);
  return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
}

export default function Coach() {
  const [turns, setTurns] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [me, setMe] = useState(null);
  const session = useRef("");
  const player = useRef(null);
  const unlocked = useRef(false);
  const sheet = useRef(null);
  const silent = useRef("");
  const [speaking, setSpeaking] = useState(null); // the turn being voiced
  const [voicing, setVoicing] = useState(false); // waiting for TTS audio
  const [surprised, setSurprised] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const voiced = useRef(null);

  useEffect(() => { api("/settings/profile").then(setMe).catch((e) => setError(e.message)); }, []);
  // Brief reactions when a reply lands: shocked at flags, happy when clean.
  const newest = turns[turns.length - 1];
  useEffect(() => {
    if (!newest) return;
    const set = newest.flags.length ? setSurprised : setCelebrate;
    set(true);
    const timer = setTimeout(() => set(false), newest.flags.length ? 1800 : 2500);
    return () => { clearTimeout(timer); set(false); };
  }, [newest?.turn_id]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  function unlockAudio() {
    if (unlocked.current || !player.current) return;
    unlocked.current = true;
    silent.current = silentWav();
    player.current.src = silent.current;
    player.current.play().catch(() => {});
  }

  function play(url) {
    player.current.src = url;
    player.current.play().catch(() => {}); // autoplay blocked: the replay button still works
  }

  function browserVoice(text) {
    if (!window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(text);
    // Beginner replies are mostly in the native language.
    const spoken = me?.profile.level === "beginner" ? me.profile.native_language : me?.profile.target_language;
    utterance.lang = LOCALES[spoken?.toLowerCase()] || "en-US";
    utterance.onstart = () => setSpeaking(voiced.current);
    utterance.onend = utterance.onerror = () => setSpeaking(null);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }

  async function voice(turn) {
    voiced.current = turn;
    window.speechSynthesis?.cancel();
    if (turn.audio) return play(turn.audio);
    setVoicing(true);
    try {
      const out = await api("/sessions/tts", { json: { session_id: session.current, turn_id: turn.turn_id } });
      const bytes = Uint8Array.from(atob(out.audio), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: out.mime }));
      setTurns((all) => all.map((t) => (t.turn_id === turn.turn_id ? { ...t, audio: url } : t)));
      play(url);
    } catch (e) {
      setError(e.status === 429
        ? "Gemini voice limit reached on your key, so I'm using your device's voice."
        : `Using your device's voice. ${e.message}`);
      browserVoice(turn.reply);
    } finally {
      setVoicing(false);
    }
  }

  async function send(input) {
    setBusy(true);
    setError("");
    try {
      const turn = await api("/sessions/coach-turn", { form: formData({ ...input, session_id: session.current }) });
      session.current = turn.session_id;
      setTurns((all) => [...all, turn]);
      setDraft("");
      voice(turn);
    } catch (e) {
      setError(e.message);
      if (input.audio && (e.status === 422 || e.status === 415)) setTyping(true);
    } finally {
      setBusy(false);
    }
  }

  const { recording, seconds, start, stop } = useRecorder((blob) => send({ audio: blob }), 60);

  async function toggleMic() {
    unlockAudio();
    setError("");
    if (recording) return stop();
    try {
      await start();
    } catch {
      setTyping(true);
      setError("Microphone unavailable. Type instead.");
    }
  }

  const latest = turns[turns.length - 1];
  const mood = recording ? "listening"
    : busy ? "thinking"
    : surprised ? "flag"
    : speaking ? (speaking.flags.length ? "roasting" : "talking")
    : voicing ? "thinking"
    : celebrate ? "celebrating"
    : "idle";
  const language = me?.profile.target_language || "your target language";
  const status = recording ? `Listening… ${clock(seconds)}` : busy ? "Judging you…" : "";

  return (
    <main className="flex flex-1 flex-col">
      <h1 className="sr-only">Roast Coach</h1>
      <audio ref={player} playsInline
        onPlaying={() => player.current.src !== silent.current && setSpeaking(voiced.current)}
        onPause={() => setSpeaking(null)} onEnded={() => setSpeaking(null)} />

      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-4">
        <PlushieTutor mood={mood} isSpeaking={Boolean(speaking)} className="w-[min(72vw,34dvh,18rem)] shrink-0" />

        <div aria-live="polite" className="card relative w-full text-center">
          <span aria-hidden className="absolute -top-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 bg-paper" />
          {status ? (
            <p className="text-lg font-bold text-mute">{status}</p>
          ) : latest ? (
            <>
              <p className="max-h-40 overflow-y-auto text-lg font-bold">{latest.reply}</p>
              <button onClick={() => voice(latest)} className="link mt-2">▶ Play again</button>
            </>
          ) : (
            <p className="text-lg font-bold">
              {me?.profile.level === "beginner" ? `Say hi, and I'll teach you your first ${language}.` : `Tell me about your day, in ${language}.`}
            </p>
          )}
        </div>

        {latest && !recording && !busy && <FlagChips key={latest.turn_id} flags={latest.flags} />}
        {latest && !latest.memory_ok && <p className="text-xs text-mute">Mistake memory is offline for this turn.</p>}
        {me && !me.has_api_key && <Link href="/settings" className="soft">Add your Gemini key to start →</Link>}
      </div>

      <div className="sticky bottom-0 -mx-5 bg-cream px-5 shadow-[0_-14px_14px_var(--color-cream)] pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
        {error && <p role="alert" className="mb-2 text-center text-sm font-bold text-coral">{error}</p>}
        {typing && (
          <form className="rise mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); unlockAudio(); if (draft.trim()) send({ text: draft }); }}>
            <input className="field min-w-0" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1500} placeholder="Type what you'd say" aria-label="Your message" />
            <button className="btn" disabled={busy}>Send</button>
          </form>
        )}
        <div className="grid grid-cols-[3rem_1fr_3rem] items-center">
          <button onClick={() => sheet.current.showModal()} disabled={!turns.length} aria-label={`History (${turns.length})`}
            className="grid h-12 w-12 place-items-center rounded-full bg-sand disabled:opacity-40">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 12a9 9 0 1 0 3-6.700M3 4v4h4M12 8v4l3 2" />
            </svg>
          </button>
          <button onClick={toggleMic} disabled={busy} aria-label={recording ? "Stop and send" : "Start recording"}
            className={`grid h-20 w-20 place-items-center justify-self-center rounded-full text-white shadow-soft transition active:scale-95 disabled:opacity-40 ${recording ? "bg-leaf ring-8 ring-leaf/20" : "bg-coral ring-8 ring-coral/15"}`}>
            {recording ? <span className="h-6 w-6 rounded-md bg-white" /> : (
              <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
            )}
          </button>
          <button onClick={() => { stop(); setTyping(!typing); }} aria-pressed={typing}
            aria-label={typing ? "Hide keyboard" : "Type instead"}
            className={`grid h-12 w-12 place-items-center rounded-full ${typing ? "bg-cocoa text-white" : "bg-sand"}`}>
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <rect x="2" y="6" width="20" height="12" rx="3" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8" />
            </svg>
          </button>
        </div>
      </div>

      <dialog ref={sheet} aria-label="Conversation history" className="sheet rounded-t-3xl bg-cream p-5 text-cocoa"
        onClick={(e) => e.target === sheet.current && sheet.current.close()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-black">This conversation</h2>
          <button className="soft" onClick={() => sheet.current.close()}>Close</button>
        </div>
        <ol className="space-y-4">
          {[...turns].reverse().map((t) => (
            <li key={t.turn_id} className="card space-y-3">
              <p className="text-sm text-mute"><b>You:</b> {t.transcript}</p>
              <p className="font-bold">{t.reply}</p>
              <FlagChips flags={t.flags} />
              <button onClick={() => { sheet.current.close(); voice(t); }} className="link">▶ Play</button>
            </li>
          ))}
        </ol>
      </dialog>
    </main>
  );
}
