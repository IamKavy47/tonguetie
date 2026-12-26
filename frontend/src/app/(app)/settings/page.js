"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import PeekCard from "@/components/PeekCard";
import { api, setToken } from "@/lib/api";
import { useSubmit } from "@/lib/useSubmit";

const LANGUAGES = ["English", "Hindi", "Japanese", "Spanish", "French", "German", "Korean"];

export default function Settings() {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [profile, setProfile] = useState(null);
  const [saved, setSaved] = useState("");
  const [loadError, setLoadError] = useState("");

  const load = (data) => { setMe(data); setProfile(data.profile); };
  useEffect(() => { api("/settings/profile").then(load).catch((e) => setLoadError(e.message)); }, []);

  const key = useSubmit(async ({ api_key }) => {
    setSaved("");
    await api("/settings/api-key", { json: { api_key } });
    setMe((m) => ({ ...m, has_api_key: true }));
    setSaved("key");
    document.getElementById("api_key").value = "";
  });
  const prefs = useSubmit(async () => {
    setSaved("");
    load(await api("/settings/profile", { method: "PUT", json: profile }));
    setSaved("profile");
  });
  const set = (name) => (e) => { setSaved(""); setProfile({ ...profile, [name]: e.target.value }); };

  if (!profile) return <p className="py-16 text-center text-mute">{loadError || "Loading…"}</p>;
  return (
    <main className="space-y-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-3">
      <h1 className="sr-only">Settings</h1>

      <PeekCard mood={key.busy || prefs.busy ? "thinking" : key.error || prefs.error ? "flag" : saved ? "celebrating" : "idle"}>
      <form onSubmit={key.onSubmit} className="space-y-3 pt-1">
        <h2 className="text-lg font-black">Your Gemini API key</h2>
        <p className="text-sm text-mute">
          {me.has_api_key ? "A key is saved (encrypted). Paste a new one to replace it." : "Create a key in Google AI Studio, then paste it here. It is encrypted before storage and never shown again."}{" "}
          <a className="text-coral underline" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Get a key</a>
        </p>
        <input id="api_key" className="field" name="api_key" type="password" autoComplete="off" minLength={20} placeholder="Paste key" required />
        <button className="btn w-full" disabled={key.busy}>{key.busy ? "Checking…" : "Check and save"}</button>
        {key.error && <p role="alert" className="text-sm text-coral">{key.error}</p>}
        {saved === "key" && <p role="status" className="text-sm text-leaf">Key works and is saved.</p>}
      </form>
      </PeekCard>

      <form onSubmit={prefs.onSubmit} className="card space-y-3">
        <h2 className="text-lg font-black">What I remember about you</h2>
        <datalist id="languages">{LANGUAGES.map((l) => <option key={l} value={l} />)}</datalist>
        {[["native_language", "Native language"], ["target_language", "Learning"]].map(([name, label]) => (
          <label key={name} className="block text-sm text-mute">{label}
            <input className="field mt-1 text-cocoa" list="languages" value={profile[name]} onChange={set(name)} minLength={2} maxLength={40} required />
          </label>
        ))}
        <fieldset>
          <legend className="text-sm text-mute">How much of it do you know?</legend>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {[["beginner", "Nothing yet"], ["intermediate", "Some"], ["advanced", "A lot"]].map(([value, label]) => {
              const on = (profile.level || "intermediate") === value;
              return (
                <button type="button" key={value} aria-pressed={on} className={on ? "btn !px-2" : "soft !px-2"}
                  onClick={() => { setSaved(""); setProfile({ ...profile, level: value }); }}>{label}</button>
              );
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-sm text-mute">Roast level</legend>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {["Gentle", "Cheeky", "Savage"].map((label, i) => (
              <button type="button" key={label} aria-pressed={profile.roast_level === i + 1}
                onClick={() => { setSaved(""); setProfile({ ...profile, roast_level: i + 1 }); }}
                className={profile.roast_level === i + 1 ? "btn !px-2" : "soft !px-2"}>{label}</button>
            ))}
          </div>
        </fieldset>
        <label className="block text-sm text-mute">Goals
          <textarea className="field mt-1 text-cocoa" value={profile.goals} onChange={set("goals")} maxLength={500} placeholder="Sound relaxed in stand-ups" />
        </label>
        <label className="block text-sm text-mute">Habits you already know about
          <textarea className="field mt-1 text-cocoa" value={profile.common_habits} onChange={set("common_habits")} maxLength={500} placeholder="I say “basically” constantly" />
        </label>
        <button className="btn w-full" disabled={prefs.busy}>Save preferences</button>
        {prefs.error && <p role="alert" className="text-sm text-coral">{prefs.error}</p>}
        {saved === "profile" && <p role="status" className="text-sm text-leaf">Saved.</p>}
      </form>

      <button className="soft w-full" onClick={() => { setToken(null); router.replace("/login"); }}>Log out ({me.email})</button>
    </main>
  );
}
