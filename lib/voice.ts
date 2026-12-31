// On-device voice: TinyASR (WebAssembly) for listening, Web Speech API for speaking.
// Nothing about the audio leaves the browser. See https://huggingface.co/TelegramMessenger/TinyASR

const WASM_URL =
  "https://cdn.jsdelivr.net/gh/dkaraush/tinyasr@c2e03f26442ab2e4b9e14c3919a85eede2f86d84/web/tinyasr.wasm";
const HF_MODELS = "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models";
const VAD_URL = `${HF_MODELS}/silero_vad.onnx.gz`;
const MODEL_URL = `${HF_MODELS}/en-ru-uk.tzf.gz`; // English, Russian, Ukrainian (~33 MB)

export type AsrLang = "en" | "ru" | "uk";

export function preferredAsrLang(): AsrLang {
  const l = (typeof navigator !== "undefined" ? navigator.language || "en" : "en")
    .slice(0, 2)
    .toLowerCase();
  return l === "ru" || l === "uk" ? l : "en";
}

interface Word {
  text: string;
  join?: boolean;
}
type AsrEvent =
  | { type: "commit"; words: Word[] }
  | { type: "replace"; words: Word[] }
  | { type: "partial"; open: Word[]; tail: Word[] }
  | { type: "eou"; at: number; p: number };

interface WorkerMessage {
  type: string;
  ev?: AsrEvent[];
  text?: string;
}

export interface ListenCallbacks {
  onPartial?: (text: string) => void;
  onTurn?: (text: string) => void;
  onError?: (message: string) => void;
}

let worker: Worker | null = null;
let enginePromise: Promise<void> | null = null;

let listening = false;
let finishMode: "send" | null = null;
let callbacks: ListenCallbacks = {};
let committed: Word[] = [];
let open: Word[] = [];
let tail: Word[] = [];

let micStream: MediaStream | null = null;
let micCtx: AudioContext | null = null;

function joinWords(words: Word[]): string {
  let out = "";
  for (const w of words) {
    if (w.text === "\n" || w.text === "\n\n") {
      out += "\n";
    } else {
      out += (out && !w.join ? " " : "") + w.text;
    }
  }
  return out.trim();
}

const transcript = () => joinWords([...committed, ...open, ...tail]);

function handleEvents(ev: AsrEvent[]) {
  let end = false;
  for (const e of ev) {
    if (e.type === "commit") {
      committed.push(...e.words);
      open = [];
      tail = [];
    } else if (e.type === "replace") {
      committed = e.words;
      open = [];
      tail = [];
    } else if (e.type === "partial") {
      open = e.open;
      tail = e.tail;
    } else if (e.type === "eou" && e.p > 0.5 && !finishMode) {
      end = true;
    }
  }
  if (finishMode === "send") {
    finishMode = null;
    const text = transcript();
    const cb = callbacks.onTurn;
    callbacks = {};
    closeMic();
    if (text) cb?.(text);
    return;
  }
  if (end) {
    finishListening();
    return;
  }
  callbacks.onPartial?.(transcript());
}

async function fetchGunzip(
  url: string,
  onProgress?: (got: number, total: number) => void
): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not download the speech model (${res.status}).`);
  const total = Number(res.headers.get("content-length")) || 0;
  const reader = res.body?.getReader();
  if (!reader) throw new Error("Could not download the speech model.");
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onProgress?.(got, total);
  }
  const blob = new Blob(parts as BlobPart[]);
  return new Response(
    blob.stream().pipeThrough(new DecompressionStream("gzip"))
  ).arrayBuffer();
}

function failTurn(text: string) {
  listening = false;
  finishMode = null;
  const onError = callbacks.onError;
  callbacks = {};
  closeMic();
  onError?.(text);
}

/** Downloads the engine + model once and loads them in a worker. */
export function ensureEngine(
  onProgress?: (got: number, total: number) => void
): Promise<void> {
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    const wasm = await fetch(WASM_URL).then((r) => {
      if (!r.ok) throw new Error(`Could not download the speech engine (${r.status}).`);
      return r.arrayBuffer();
    });
    const vad = await fetchGunzip(VAD_URL);
    const model = await fetchGunzip(MODEL_URL, onProgress);

    const w = new Worker("/tinyasr-worker.js");
    await new Promise<void>((resolve, reject) => {
      w.onmessage = (e: MessageEvent<WorkerMessage>) => {
        const m = e.data;
        if (m.type === "ready") {
          w.postMessage({ type: "model", buf: model }, [model]);
        } else if (m.type === "loaded") {
          resolve();
        } else if (m.type === "error") {
          if (worker) failTurn(m.text || "Recognition failed.");
          else reject(new Error(m.text || "The speech engine failed to start."));
        } else if (m.type === "events" && m.ev) {
          handleEvents(m.ev);
        }
      };
      w.onerror = () => {
        if (!worker) reject(new Error("The speech engine failed to start."));
        else failTurn("The speech engine stopped unexpectedly.");
      };
      w.postMessage({ type: "init", wasm, vad }, [wasm, vad]);
    });
    worker = w;
  })().catch((e) => {
    enginePromise = null;
    throw e;
  });
  return enginePromise;
}

/** Opens the microphone and streams 16 kHz audio into a new recognizer session. */
export async function startListening(lang: AsrLang, cbs: ListenCallbacks): Promise<void> {
  if (!worker) throw new Error("The speech engine is not loaded.");
  closeMic();
  worker.postMessage({ type: "cancel" });
  callbacks = cbs;
  committed = [];
  open = [];
  tail = [];
  finishMode = null;
  worker.postMessage({ type: "start", lang });
  listening = true;
  try {
    await openMic((x) => {
      if (!listening || !worker) return;
      worker.postMessage({ type: "audio", x }, [x.buffer]);
    });
  } catch (err) {
    listening = false;
    callbacks = {};
    worker.postMessage({ type: "cancel" });
    throw err;
  }
}

/** Ends the current turn and delivers the transcript to onTurn. */
export function finishListening() {
  if (!listening) return;
  listening = false;
  finishMode = "send";
  closeMic();
  worker?.postMessage({ type: "stop" });
}

/** Drops the current turn without delivering anything. */
export function cancelListening() {
  if (!listening && !finishMode) return;
  listening = false;
  finishMode = null;
  callbacks = {};
  closeMic();
  worker?.postMessage({ type: "cancel" });
}

// ---------- microphone ----------

async function openMic(onChunk: (x: Float32Array) => void) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  micStream = stream;
  const ctx = new AudioContext();
  micCtx = ctx;
  // Resample the device's native rate to 16 kHz (linear interpolation over a 3-tap average),
  // emitting 40 ms (640 sample) pieces.
  const proc = `class P extends AudioWorkletProcessor{constructor(){super();this.r=sampleRate/16000;this.t=0;this.p=0;this.q=0;this.o=[]}
process(i){const c=i[0][0];if(!c)return true;const r=this.r,n=c.length,x=new Float32Array(n);
for(let j=0;j<n;j++){const a=j>0?c[j-1]:this.p,b=c[j],d=j+1<n?c[j+1]:c[j];x[j]=r>=2?(a+b+d)/3:b}
let t=this.t;while(t<n-1){const k=Math.floor(t),f=t-k,a=k<0?this.q:x[k];this.o.push(a+(x[k+1]-a)*f);t+=r}
this.t=t-n;this.p=c[n-1];this.q=x[n-1];
if(this.o.length>=640){const o=Float32Array.from(this.o);this.o=[];this.port.postMessage(o,[o.buffer])}return true}}
registerProcessor("p",P)`;
  await ctx.audioWorklet.addModule(
    URL.createObjectURL(new Blob([proc], { type: "text/javascript" }))
  );
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, "p");
  node.port.onmessage = (ev: MessageEvent<Float32Array>) => onChunk(ev.data);
  src.connect(node);
  if (ctx.state === "suspended") await ctx.resume();
}

function closeMic() {
  if (micStream) {
    micStream.getTracks().forEach((t) => t.stop());
    micStream = null;
  }
  if (micCtx) {
    void micCtx.close();
    micCtx = null;
  }
}

// ---------- speech synthesis ----------

function toSpeechText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_~#|]{1,3}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function chunkText(text: string, max = 200): string[] {
  const sentences = text.match(/[^.!?。！？]+[.!?。！？]*\s*/g) ?? [text];
  const chunks: string[] = [];
  let cur = "";
  for (let piece of sentences) {
    while (piece.length > max) {
      if (cur) {
        chunks.push(cur.trim());
        cur = "";
      }
      chunks.push(piece.slice(0, max).trim());
      piece = piece.slice(max);
    }
    if ((cur + piece).length > max) {
      chunks.push(cur.trim());
      cur = piece;
    } else {
      cur += piece;
    }
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks.filter(Boolean);
}

/** Speaks text aloud with the browser's speech synthesis. onEnd fires on completion or cancellation. */
export function speak(text: string, onEnd?: () => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onEnd?.();
    return;
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  const chunks = chunkText(toSpeechText(text));
  if (!chunks.length) {
    onEnd?.();
    return;
  }
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    onEnd?.();
  };
  const lang = document.documentElement.lang || navigator.language || "en-US";
  chunks.forEach((chunk, i) => {
    const u = new SpeechSynthesisUtterance(chunk);
    u.lang = lang;
    if (i === chunks.length - 1) {
      u.onend = finish;
      u.onerror = finish;
    }
    synth.speak(u);
  });
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
