import { useEffect, useRef, useState } from "react";
import { Mic, Square, X } from "lucide-react";

const LIMIT = 10 * 60;
const formats = [
  ["audio/mp4", "m4a"],
  ["audio/webm", "webm"],
  ["audio/ogg", "ogg"],
];
const clock = (n: number) =>
  Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");

// Records a memo and hands back an ordinary audio file, so it uploads, plays
// and can be filed like anything else shared in chat.
export default function VoiceMemo({ disabled, onFile, onError }: any) {
  const [seconds, setSeconds] = useState(-1);
  const rec = useRef<MediaRecorder | null>(null),
    keep = useRef(true),
    alive = useRef(true),
    timer = useRef<any>(0);
  const recording = seconds >= 0;
  function stop(save: boolean) {
    keep.current = save;
    if (rec.current?.state === "recording") rec.current.stop();
  }
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stop(false);
    };
  }, []);
  async function start() {
    onError("");
    if (!navigator.mediaDevices?.getUserMedia || !("MediaRecorder" in window))
      return onError("This browser can’t record audio. Attach a file instead.");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const quit = () => stream.getTracks().forEach((t) => t.stop());
      if (!alive.current) return quit();
      const format = formats.find(([t]) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(
        stream,
        format ? { mimeType: format[0] } : undefined,
      );
      const parts: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && parts.push(e.data);
      r.onstop = () => {
        clearInterval(timer.current);
        quit();
        if (!alive.current) return;
        setSeconds(-1);
        if (!keep.current || !parts.length) return;
        const type = (r.mimeType || "audio/webm").split(";")[0];
        const ext = formats.find(([t]) => t === type)?.[1] || "webm";
        const at = new Date().toLocaleString("en-US", {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        });
        onFile(
          new File(parts, "Voice memo " + at.replace(/[:,]/g, " ").replace(/\s+/g, " ") + "." + ext, { type }),
        );
      };
      keep.current = true;
      rec.current = r;
      r.start();
      setSeconds(0);
      const began = Date.now();
      timer.current = setInterval(() => {
        const n = Math.floor((Date.now() - began) / 1000);
        setSeconds(n);
        if (n >= LIMIT) stop(true);
      }, 500);
    } catch (e: any) {
      onError(
        e.name === "NotAllowedError"
          ? "Microphone access is off. Allow it in your browser, then try again."
          : e.name === "NotFoundError"
            ? "No microphone found."
            : "Recording could not start. Try again.",
      );
    }
  }
  if (!recording)
    return (
      <button
        type="button"
        className="chat-tool"
        aria-label="Record voice memo"
        title="Voice memo"
        disabled={disabled}
        onClick={start}
      >
        <Mic size={18} />
      </button>
    );
  return (
    <span className="voice-recording">
      <span className="voice-dot" aria-hidden="true" />
      <span role="timer" aria-label="Recording length">
        {clock(seconds)}
      </span>
      <button
        type="button"
        className="chat-tool"
        aria-label="Stop and attach memo"
        title="Stop and attach"
        onClick={() => stop(true)}
      >
        <Square size={16} />
      </button>
      <button
        type="button"
        className="chat-tool"
        aria-label="Discard memo"
        title="Discard"
        onClick={() => stop(false)}
      >
        <X size={18} />
      </button>
    </span>
  );
}
