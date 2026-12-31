// TinyASR WebAssembly engine worker (single thread).
// Protocol:
//   in : {type:"init", wasm:ArrayBuffer, vad:ArrayBuffer}
//        {type:"model", buf:ArrayBuffer}
//        {type:"start", lang:string}
//        {type:"audio", x:Float32Array (16 kHz mono)}
//        {type:"stop"}   -> finishes the session, posts final events
//        {type:"cancel"} -> drops the session
//   out: {type:"ready"} | {type:"loaded"} | {type:"events", ev:[]} | {type:"error", text}

let ex = null;
let MEM = null;
let M = 0;
let S = 0;
let vadPtr = 0;
let vadLen = 0;

const mem = () => new Uint8Array(MEM.buffer);

function str(p) {
  if (!p) return null;
  const m = mem();
  let e = p;
  while (m[e]) e++;
  return new TextDecoder().decode(m.slice(p, e));
}

function put(b) {
  const p = ex.tinyasr_alloc(b.length);
  mem().set(b, p);
  return [p, b.length];
}

function free(a) {
  ex.tinyasr_dealloc(a[0], a[1]);
}

function cstr(s) {
  return put(new TextEncoder().encode(s + "\0"));
}

function fail(msg) {
  self.postMessage({ type: "error", text: String(msg) });
}

function takeErr(ptr, len) {
  const e = str(ptr);
  ex.tinyasr_dealloc(ptr, len);
  return e;
}

self.onmessage = (ev) => {
  const m = ev.data;
  try {
    if (m.type === "init") {
      ex = new WebAssembly.Instance(new WebAssembly.Module(m.wasm), {
        env: { now: () => performance.now() / 1000 },
      }).exports;
      MEM = ex.memory;
      const v = put(new Uint8Array(m.vad));
      [vadPtr, vadLen] = v;
      self.postMessage({ type: "ready" });
    } else if (m.type === "model") {
      if (!ex) return fail("engine not initialized");
      const a = put(new Uint8Array(m.buf));
      const err = ex.tinyasr_alloc(256);
      M = ex.tinyasr_load(a[0], a[1], vadPtr, vadLen, err, 256);
      free(a);
      const e = takeErr(err, 256);
      if (!M) return fail(e || "could not load the speech model");
      self.postMessage({ type: "loaded" });
    } else if (m.type === "start") {
      if (!M) return fail("speech model not loaded");
      if (S) {
        ex.tinyasr_session_free(S);
        S = 0;
      }
      const l = cstr(m.lang);
      const err = ex.tinyasr_alloc(512);
      S = ex.tinyasr_session_new(M, l[0], ex.tinyasr_clock(), 1, 0, err, 512);
      free(l);
      const e = takeErr(err, 512);
      if (!S) return fail(e || "could not start recognition");
    } else if (m.type === "audio") {
      if (!S) return;
      const n = m.x.length;
      const p = ex.tinyasr_alloc(n * 4);
      new Float32Array(MEM.buffer, p, n).set(m.x);
      const ev = JSON.parse(str(ex.tinyasr_session_push(S, p, n)));
      ex.tinyasr_dealloc(p, n * 4);
      if (ev.length) self.postMessage({ type: "events", ev });
    } else if (m.type === "stop") {
      if (!S) return;
      const ev = JSON.parse(str(ex.tinyasr_session_finish(S)));
      ex.tinyasr_session_free(S);
      S = 0;
      self.postMessage({ type: "events", ev });
    } else if (m.type === "cancel") {
      if (S) {
        ex.tinyasr_session_free(S);
        S = 0;
      }
    }
  } catch (err) {
    fail(err && err.message ? err.message : err);
  }
};
