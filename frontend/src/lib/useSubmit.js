"use client";
import { useState } from "react";

/** Form submit helper: collects fields, tracks busy/error state. */
export function useSubmit(action) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function onSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await action(Object.fromEntries(new FormData(event.target)));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, onSubmit };
}
