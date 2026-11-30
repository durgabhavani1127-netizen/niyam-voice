import { useCallback, useEffect, useRef, useState } from "react";
import type { Language } from "@/lib/niyam/engine";

type SpeechError = "unsupported" | "permission" | "recognition" | "audio";
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult:
    | ((event: {
        results: { [index: number]: { [index: number]: { transcript: string } } };
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
interface RecognitionConstructor {
  new (): Recognition;
}
type SpeechWindow = Window & {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
};
const locales: Record<Language, string> = { en: "en-IN", hi: "hi-IN", te: "te-IN" };

export function useNiyamVoice(
  language: Language,
  silent: boolean,
  onTranscript: (text: string) => void,
  onFailure: (error: SpeechError) => void,
) {
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [level, setLevel] = useState(0);
  const recognizer = useRef<Recognition | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const animation = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generation = useRef(0);
  const speechGeneration = useRef(0);
  const callbacks = useRef({ onTranscript, onFailure });
  useEffect(() => {
    callbacks.current = { onTranscript, onFailure };
  }, [onTranscript, onFailure]);

  const stopMeter = useCallback(() => {
    if (animation.current !== null) cancelAnimationFrame(animation.current);
    animation.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (audio.current) void audio.current.close().catch(() => {});
    audio.current = null;
    setLevel(0);
  }, []);
  const stopSpeaking = useCallback(() => {
    speechGeneration.current += 1;
    if (speechTimer.current !== null) clearTimeout(speechTimer.current);
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);
  const stopListening = useCallback(() => {
    generation.current += 1;
    if (timer.current !== null) clearTimeout(timer.current);
    const current = recognizer.current;
    if (current) {
      current.onend = null;
      current.onerror = null;
      current.onresult = null;
      current.abort();
    }
    recognizer.current = null;
    stopMeter();
    setListening(false);
  }, [stopMeter]);
  const stopAll = useCallback(() => {
    stopListening();
    stopSpeaking();
  }, [stopListening, stopSpeaking]);
  useEffect(() => {
    const w = window as SpeechWindow;
    setSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    return stopAll;
  }, [stopAll]);
  useEffect(() => {
    if (silent) stopSpeaking();
  }, [silent, stopSpeaking]);
  useEffect(() => {
    stopListening();
  }, [language, stopListening]);

  const speak = useCallback(
    (text: string, locale = locales[language], onDone?: () => void) => {
      stopSpeaking();
      if (silent) {
        onDone?.();
        return;
      }
      if (!("speechSynthesis" in window)) {
        callbacks.current.onFailure("audio");
        onDone?.();
        return;
      }
      const id = speechGeneration.current;
      // Fixed copy only. Short utterances avoid long browser speech queues.
      const sentences = text
        .split(/(?<=[.!?।])\s+|\n+/)
        .filter(Boolean)
        .flatMap((sentence) => {
          const words = sentence.split(/\s+/);
          const parts: string[] = [];
          for (let i = 0; i < words.length; i += 11) parts.push(words.slice(i, i + 11).join(" "));
          return parts;
        });
      let index = 0;
      const finish = () => {
        if (id !== speechGeneration.current) return;
        if (speechTimer.current !== null) clearTimeout(speechTimer.current);
        setSpeaking(false);
        onDone?.();
      };
      const next = () => {
        if (id !== speechGeneration.current) return;
        const sentence = sentences[index++];
        if (!sentence) {
          finish();
          return;
        }
        const utterance = new SpeechSynthesisUtterance(sentence);
        utterance.lang = locale;
        utterance.rate = 0.94;
        const voices = window.speechSynthesis.getVoices();
        const voice =
          voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ??
          voices.find((v) => v.lang.split("-")[0] === locale.split("-")[0]);
        if (voice) utterance.voice = voice;
        utterance.onend = next;
        utterance.onerror = (event) => {
          if (event.error !== "canceled" && event.error !== "interrupted")
            callbacks.current.onFailure("audio");
          finish();
        };
        window.speechSynthesis.speak(utterance);
      };
      setSpeaking(true);
      // Some browsers block automatic audio without firing an event.
      speechTimer.current = setTimeout(finish, Math.max(8000, text.length * 140));
      next();
    },
    [language, silent, stopSpeaking],
  );

  const startListening = useCallback(() => {
    stopListening();
    stopSpeaking();
    const w = window as SpeechWindow;
    const Constructor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Constructor) {
      callbacks.current.onFailure("unsupported");
      return;
    }
    const current = new Constructor();
    current.lang = locales[language];
    current.continuous = false;
    current.interimResults = false;
    current.maxAlternatives = 1;
    recognizer.current = current;
    const id = generation.current;
    let completed = false;
    const finish = () => {
      if (id !== generation.current) return;
      if (timer.current !== null) clearTimeout(timer.current);
      stopMeter();
      setListening(false);
      recognizer.current = null;
    };
    current.onresult = (event) => {
      if (id !== generation.current) return;
      const text = event.results[0]?.[0]?.transcript.trim();
      completed = true;
      finish();
      if (text) callbacks.current.onTranscript(text);
      else callbacks.current.onFailure("recognition");
    };
    current.onerror = (event) => {
      if (id !== generation.current) return;
      completed = true;
      finish();
      callbacks.current.onFailure(
        event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "permission"
          : "recognition",
      );
    };
    current.onend = () => {
      if (id !== generation.current) return;
      finish();
      if (!completed) {
        completed = true;
        callbacks.current.onFailure("recognition");
      }
    };
    try {
      current.start();
      setListening(true);
    } catch {
      completed = true;
      finish();
      callbacks.current.onFailure("recognition");
      return;
    }
    timer.current = setTimeout(() => {
      if (id !== generation.current || completed) return;
      completed = true;
      current.abort();
      finish();
      callbacks.current.onFailure("recognition");
    }, 16000);
    // Live amplitude only. No MediaRecorder, audio buffers, or storage.
    if (navigator.mediaDevices?.getUserMedia) {
      void navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((media) => {
          if (id !== generation.current || completed) {
            media.getTracks().forEach((track) => track.stop());
            return;
          }
          stream.current = media;
          const context = new AudioContext();
          audio.current = context;
          const analyser = context.createAnalyser();
          analyser.fftSize = 256;
          context.createMediaStreamSource(media).connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            if (id !== generation.current || completed) return;
            analyser.getByteTimeDomainData(data);
            const energy = Math.sqrt(
              data.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / data.length,
            );
            setLevel(Math.min(3, Math.ceil(energy * 35)));
            animation.current = requestAnimationFrame(tick);
          };
          tick();
        })
        .catch(() => {
          /* Speech may still work when a separate audio meter is unavailable. */
        });
    }
  }, [language, stopListening, stopSpeaking, stopMeter]);

  return {
    supported,
    listening,
    speaking,
    level,
    speak,
    startListening,
    stopListening,
    stopSpeaking,
    stopAll,
  };
}
