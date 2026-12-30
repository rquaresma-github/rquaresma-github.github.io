// The page's sound: what synth.js makes, played with the game's volumes (`Sound.swift`). Nothing here may stop the
// fight: without Web Audio or a worker it's simply silent.
const MASTER = 0.6, MUSIC = 0.55, RATE = 44100;
let context, out, tune = null, wanted = null, muted = false; const made = {}, last = {};
try { muted = localStorage.getItem('muted') === '1'; } catch {}
const buffer = name => {
  if (!made[name]) return null;
  if (!made[name].getChannelData) { const b = context.createBuffer(1, made[name].length, RATE); b.getChannelData(0).set(made[name]); made[name] = b; }
  return made[name];
};
/** Has the sounds made: after the page is ready to play, so the start isn't slower. */
export function prepare(module, pack) {
  try {
    const worker = new Worker(new URL('synth.js?v=59005a40d6', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { name, samples } }) => { if (samples) made[name] = samples; if (name === wanted) music(name); };
    worker.onerror = e => console.warn('no sound: ' + e.message);
    worker.postMessage({ module, pack });
  } catch (e) { console.warn('no sound: ' + e); }
}
/** Called in a tap or a key press: browsers allow no sound before one. */
export function wake() {
  try {
    if (!context) {
      if (navigator.audioSession) navigator.audioSession.type = 'ambient';   // (as the game: the phone's silent switch, and the player's own music goes on)
      context = new AudioContext(); out = context.createGain(); out.gain.value = muted ? 0 : MASTER; out.connect(context.destination);
    }
    if (context.state !== 'running') context.resume().catch(() => {});
  } catch { context = null; }
}
export function play(i) {
  if (!context || context.state !== 'running' || muted) return;
  const now = context.currentTime; if (now - (last[i] ?? -1) < 0.03) return;   // (several at once play once, as in the game)
  const b = buffer(i); if (!b) return;
  last[i] = now; const s = context.createBufferSource(); s.buffer = b; s.connect(out); s.start();
}
/** The song to play, from its start: 'guardian' round and round, 'victory' once, null none. Not made yet: once it is. */
export function music(name, fade = 0.3) {
  wanted = name; if (!context) return;
  if (tune) { const { source, gain } = tune, t = context.currentTime; gain.gain.setTargetAtTime(0, t, fade / 3); source.stop(t + fade * 2); tune = null; }
  const b = name && buffer(name); if (!b) return;
  const source = context.createBufferSource(), gain = context.createGain(); source.buffer = b; source.loop = name === 'guardian'; gain.gain.value = MUSIC;
  source.connect(gain); gain.connect(out); source.start(); tune = { source, gain }; wanted = null;
}
export const isMuted = () => muted;
export function mute(on) {
  muted = on; try { localStorage.setItem('muted', on ? '1' : '0'); } catch {}
  if (context) out.gain.setTargetAtTime(on ? 0 : MASTER, context.currentTime, 0.02);
}
/** The page out of sight: the fight stands still, and so does its music. */
export function pause(on) { if (context) (on ? context.suspend() : context.resume()).catch(() => {}); }
