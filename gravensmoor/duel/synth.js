// Makes the game's sounds and music, from the same code and texts as the game, away from the page: in a browser that
// doesn't compile WebAssembly it takes seconds. Sends each as it's ready: `{ name, samples }`, a sound's name its number.
import { load } from './core.js?v=bd18601a37';
globalThis.onmessage = async ({ data: { module, pack } }) => {
  const { e } = await load(module);
  const give = (name, n) => { if (!n) return; const samples = new Float32Array(e.memory.buffer, e.samples(), n).slice(); postMessage({ name, samples }, [samples.buffer]); };
  const text = name => {   // (the pack: path, byte 1, contents, byte 2)
    const file = new TextDecoder().decode(pack).split('\x02').find(f => f.startsWith(`Music/${name}.txt\x01`)); return new TextEncoder().encode(file.slice(file.indexOf('\x01') + 1)); };
  const song = name => { const t = text(name), at = e.buffer(t.length); new Uint8Array(e.memory.buffer).set(t, at); give(name, e.song()); };
  const first = e.soundCount(1), all = e.soundCount(0);
  for (let i = 0; i < first; i++) give(i, e.sound(i));
  song('guardian'); song('victory');
  for (let i = first; i < all; i++) give(i, e.sound(i));   // (the other guardians', `?g=`)
  postMessage({ name: 'done' }); close();
};
