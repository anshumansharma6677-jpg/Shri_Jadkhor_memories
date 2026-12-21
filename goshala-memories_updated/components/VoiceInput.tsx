"use client";
import { useEffect, useRef, useState } from "react";
import { T } from "@/config/terms";

type Props = React.InputHTMLAttributes<HTMLInputElement> & { speechLang: string; digitsOnly?: boolean; onValue?: (v: string) => void };

/* Text box with a microphone button. Uses the browser's built-in speech recognition
   (works in Chrome on Android and desktop; the button hides if unsupported). */
export default function VoiceInput({ speechLang, digitsOnly, onValue, ...rest }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const rec = useRef<any>(null);
  const [ok, setOk] = useState(false);
  const [on, setOn] = useState(false);
  useEffect(() => { const w = window as any; setOk(!!(w.SpeechRecognition || w.webkitSpeechRecognition)); }, []);

  function toggle() {
    if (on) { rec.current?.stop(); return; }
    const w = window as any;
    const R = w.SpeechRecognition || w.webkitSpeechRecognition;
    const r = new R();
    r.lang = speechLang; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (e: any) => {
      let t: string = e.results[0][0].transcript;
      if (digitsOnly) t = t.replace(/[^0-9+]/g, "");
      if (ref.current) ref.current.value = digitsOnly ? t : `${ref.current.value} ${t}`.trim(); if (ref.current) onValue?.(ref.current.value);
    };
    r.onend = () => setOn(false);
    r.onerror = () => setOn(false);
    rec.current = r; setOn(true); r.start();
  }
  return (
    <div className="flex gap-2">
      <input ref={ref} className="field min-w-0 flex-1" {...rest} />
      {ok && (
        <button type="button" onClick={toggle} aria-pressed={on} aria-label={on ? T.voice.stop : T.voice.start}
          className={`flex min-h-12 min-w-16 flex-col items-center justify-center rounded-lg border border-line px-2 leading-tight ${on ? "bg-marigold" : "bg-white"}`}>
          <span className="text-xl">{on ? "■" : "🎤"}</span>
          <span className="text-[11px] font-semibold">{on ? T.voice.stop : T.voice.start}</span>
        </button>
      )}
    </div>
  );
}
