// Loads Play.wasm and the text pack; the same for the page and for the bot (bot.mjs). `wasm` may be a module already
// compiled, and `pack` left out: synth.js needs no game, only the sounds.
export async function load(wasm, pack) {
  let m;
  const view = () => new DataView(m.exports.memory.buffer);
  const zero = (...at) => { for (const a of at) view().setUint32(a, 0, true); return 0; };
  const wasi = {
    args_sizes_get: zero, environ_sizes_get: zero, args_get: () => 0, environ_get: () => 0,
    clock_time_get(id, p, at) { view().setBigUint64(at, BigInt(Date.now()) * 1000000n, true); return 0; },
    random_get(p, n) { crypto.getRandomValues(new Uint8Array(m.exports.memory.buffer, p, n)); return 0; },
    fd_write(fd, iovs, n, at) {   // a crash's message
      let total = 0, s = '';
      for (let i = 0; i < n; i++) { const p = view().getUint32(iovs + i * 8, true), l = view().getUint32(iovs + i * 8 + 4, true); s += new TextDecoder().decode(new Uint8Array(m.exports.memory.buffer, p, l)); total += l; }
      console.log(s.trimEnd()); view().setUint32(at, total, true); return 0; },
    proc_exit(c) { throw Error('exit ' + c); },
  };
  const module = wasm instanceof WebAssembly.Module ? wasm : await WebAssembly.compile(wasm);
  m = await WebAssembly.instantiate(module, { wasi_snapshot_preview1: new Proxy(wasi, { get: (t, k) => t[k] ?? (() => 8) }) });
  const e = m.exports; e._initialize(); if (!pack) return { e, module };
  const bytes = new Uint8Array(pack);
  const at = e.buffer(bytes.length);   // (asked first: a call can grow the memory, which replaces its buffer)
  new Uint8Array(e.memory.buffer).set(bytes, at);
  const stages = e.boot();
  return { e, stages, module,
    state: () => { const at = e.state(); return new Float32Array(e.memory.buffer, at, 10); },
    goals() { const at = e.goals(); return new Float32Array(e.memory.buffer, at, 6); },
    look() { const n = e.look(), at = e.threats(); return new Float32Array(e.memory.buffer, at, n * 5); },
    name() { const at = e.buffer(64), n = e.name(at, 64); return new TextDecoder().decode(new Uint8Array(e.memory.buffer, at, n)); } };
}
