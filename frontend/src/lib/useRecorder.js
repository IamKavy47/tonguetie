"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];
export const MAX_BYTES = 3_700_000; // stay under the server's 4 MB cap

/** MediaRecorder wrapper. `onDone(blob)` fires on stop, including automatic stops. */
export function useRecorder(onDone, maxSeconds) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [size, setSize] = useState(0);
  const rec = useRef(null);
  const timer = useRef(null);
  const done = useRef(onDone);
  const starting = useRef(false);
  done.current = onDone;

  const stop = useCallback(() => {
    if (rec.current?.state === "recording") rec.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (starting.current || rec.current?.state === "recording") return;
    starting.current = true;
    try {
      if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error("unsupported");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 });
      const chunks = [];
      let bytes = 0;
      recorder.ondataavailable = (e) => {
        chunks.push(e.data);
        bytes += e.data.size;
        setSize(bytes);
        if (bytes > MAX_BYTES) stop();
      };
      recorder.onstop = () => {
        clearInterval(timer.current);
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        done.current?.(new Blob(chunks, { type: recorder.mimeType }));
      };
      rec.current = recorder;
      recorder.start(1000);
      const began = Date.now();
      setSeconds(0);
      setSize(0);
      setRecording(true);
      timer.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - began) / 1000);
        setSeconds(elapsed);
        if (elapsed >= maxSeconds) stop();
      }, 250);
    } finally {
      starting.current = false;
    }
  }, [maxSeconds, stop]);

  // Leaving the page: release the mic and discard the clip.
  useEffect(() => () => { done.current = null; stop(); }, [stop]);

  return { recording, seconds, size, start, stop };
}

export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
