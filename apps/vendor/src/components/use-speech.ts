"use client";
/**
 * Voice notes with the browser's own speech recognition (Chrome / Edge /
 * Android Chrome). Bangla (bn-BD) or English. The words are turned into a
 * short summary and mood on our server when the note is saved.
 */
import { useCallback, useEffect, useRef, useState } from "react";

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export type SpeechLang = "bn" | "en" | "auto";

export function useSpeech() {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const wanted = useRef(false);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  const start = useCallback((lang: SpeechLang) => {
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setError("Voice recording works in Chrome or Edge. Please type the note instead.");
      return;
    }
    setError(null);
    setSeconds(0);
    const r = new Ctor();
    r.lang = lang === "en" ? "en-US" : "bn-BD";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let finalText = "";
      let interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        if (res.isFinal) finalText += res[0].transcript + " ";
        else interimText += res[0].transcript;
      }
      if (finalText) setTranscript((t) => (t + " " + finalText).trim());
      setInterim(interimText);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        wanted.current = false;
        setError("Microphone access was blocked. Allow the microphone for this site and try again.");
      }
    };
    // Chrome stops after a pause; keep listening until the agent presses stop.
    r.onend = () => {
      if (wanted.current) {
        try { r.start(); } catch { /* already started */ }
      } else {
        setRecording(false);
        setInterim("");
      }
    };
    rec.current = r;
    wanted.current = true;
    try {
      r.start();
      setRecording(true);
    } catch {
      setError("Couldn't start the microphone.");
    }
  }, []);

  const stop = useCallback(() => {
    wanted.current = false;
    rec.current?.stop();
    setRecording(false);
  }, []);

  const reset = useCallback(() => {
    setTranscript("");
    setInterim("");
  }, []);

  useEffect(() => () => { wanted.current = false; rec.current?.stop(); }, []);

  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return { recording, time, transcript, interim, error, start, stop, reset, setTranscript };
}
