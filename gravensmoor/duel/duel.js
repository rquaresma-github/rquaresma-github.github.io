// A run as a link: how it ended and Wren's path, for a friend to fight beside. No name and nothing about the player;
// it sits after the "#", which a browser never sends to the server.
// Kept short, as a long one looks like spam (README.md): a place every 0.4 s to 3 pixels, a curve between them, the
// guardian's health every 2 s, and all of it as yes-or-no answers, each taking less room the likelier it was (an
// arithmetic coder that learns as it goes; reader and writer learn the same).
export const EVERY = 24;   // simulation steps between two places of a run: 5 a second
export const VERSION = 10;   // (a new one for each change to the fight: its scores don't compare; a link holds what's left of it by 8)
const UNIT = 3, MOST = 600, SECOND = 5, KEPT = 2, CALM = 10;   // (two minutes; every 2nd place, every 10th's health)
export const BOARD = 10, LONGEST = 10;   // the best scores a link carries, and a name's letters (nearly one character each)
const LETTERS = "\0ABCDEFGHIJKLMNOPQRSTUVWXYZ -.'";   // (five bits each, the first the end; the 32nd says a digit follows)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TOP = 2 ** 32, LEAST = 2 ** 24;

/** Where the "no" of a question ends in the range: by how often it was "no" so far. */
function learner() {
  const seen = {};
  return { split(q, range) { const c = seen[q] ??= [2, 2]; return Math.floor(range / 4096) * clamp(Math.floor(4096 * c[0] / (c[0] + c[1])), 40, 4056); },
    learn(q, yes) { const c = seen[q]; c[yes] += 5; if (c[0] + c[1] > 200) { c[0] = (c[0] >> 1) + 1; c[1] = (c[1] >> 1) + 1; } } };
}
function writer() {
  const l = learner(); let low = 0n, range = TOP - 1, bytes = 4;
  const narrow = () => { while (range < LEAST) { range *= 256; low <<= 8n; bytes++; } };
  return {
    ask(q, yes) { const at = l.split(q, range); if (yes) { low += BigInt(at); range -= at; } else range = at; l.learn(q, yes ? 1 : 0); narrow(); return yes; },
    number(bits, v) { for (let i = bits - 1; i >= 0; i--) { const half = Math.floor(range / 2); if (v >> i & 1) { low += BigInt(half); range -= half; } else range = half; narrow(); } return v; },
    text() {   // the shortest number within the range: its last zeros needn't be sent
      let v = low; for (let s = BigInt(bytes * 8); s > 0n; s--) { v = (low + (1n << s) - 1n >> s) << s; if (v < low + BigInt(range)) break; v = low; }
      const out = []; for (let i = bytes - 1; i >= 0; i--) out.push(Number(v >> BigInt(i * 8) & 255n));
      while (out.length && !out.at(-1)) out.pop();
      return btoa(String.fromCharCode(...out)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
    } };
}
function reader(text) {
  const b = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)), l = learner();
  let at = 4, range = TOP - 1, v = [0, 1, 2, 3].reduce((n, i) => n * 256 + (b[i] ?? 0), 0);
  const narrow = () => { while (range < LEAST) { range *= 256; v = v * 256 + (b[at++] ?? 0); if (at > b.length + 8) throw Error('cut short'); } };
  return {
    ask(q) { const half = l.split(q, range), yes = v >= half; if (yes) { v -= half; range -= half; } else range = half; l.learn(q, yes ? 1 : 0); narrow(); return yes; },
    number(bits) { let n = 0; while (bits--) { const half = Math.floor(range / 2), yes = v >= half; if (yes) { v -= half; range -= half; } else range = half; n = n * 2 + (yes ? 1 : 0); narrow(); } return n; } };
}
/** A run's numbers, written or read by the same steps: `io` answers when reading, and is told when writing (`r`). */
function pass(io, r) {
  const o = { version: io.number(3, VERSION % 8) }; if (o.version !== VERSION % 8) throw Error('another version');
  const count = (q, most, v) => { let n = 0; while (io.ask(q + Math.min(n, 6), n < v)) if (++n > most) throw Error('too much'); return n; };
  o.stage = io.number(4, r?.stage); o.hops = io.number(5, r?.hops); o.won = io.number(1, r?.won); o.time = io.number(14, r?.time);
  o.health = o.won ? 0 : io.number(7, r?.health); o.length = io.number(10, r?.length); if (!o.length || o.length > MOST || o.health > 100) throw Error('no run');
  let now = [io.number(5, r?.places[0][0]), io.number(7, r?.places[0][1])], was = [0, 0]; o.places = [now]; o.healths = [100];
  for (let i = 1; i < Math.ceil((o.length - 1) / KEPT) + 1; i++) {   // each move, by the one before: people keep going, or keep still
    const move = [0, 0];
    for (const a of [0, 1]) {
      const v = r ? r.places[i][a] - now[a] : 0, before = Math.sign(was[a]);
      if (!io.ask('moves' + a + (a ? (move[0] ? 1 : 0) : 2) + Math.min(2, Math.abs(was[a])), v !== 0)) continue;
      const side = io.ask('side' + a + before, v > 0) ? 1 : -1;
      move[a] = side * (1 + count('far' + (side === before), 60, Math.abs(v) - 1));
    }
    now = [now[0] + move[0], now[1] + move[1]]; was = move; o.places.push(now);
  }
  for (let i = 1; i * CALM < o.length; i++) o.healths.push(o.healths.at(-1) - count('hit', 100, r ? o.healths.at(-1) - r.healths[i] : 0));
  o.board = [];   // the friends' board: a name, the phone's own number (two ANAs are two people), won, time in 1/10 s
  for (let i = 0, n = io.number(4, r?.board.length); i < n; i++) {
    const b = r?.board[i], name = [];
    for (let k = 0; k < LONGEST; k++) {
      const c = b?.name[k], v = io.number(5, !b ? 0 : c === undefined ? 0 : c >= '0' && c <= '9' ? 31 : LETTERS.indexOf(c));
      if (!v) break; name.push(v < 31 ? LETTERS[v] : String(io.number(4, Number(c))));
    }
    o.board.push({ name: name.join(''), id: io.number(6, b?.id), won: io.number(1, b?.won), time: io.number(11, b?.time) });
  }
  const sum = [o.stage, o.hops, o.won, o.time, o.health, o.length, ...o.places.flat(), ...o.healths, ...o.board.flatMap(b => [...[...b.name].map(c => c.charCodeAt(0)), b.id, b.won, b.time])].reduce((n, v) => (n * 31 + v + 7) % 4093, 1);
  if (io.number(12, sum) !== sum) throw Error('damaged');   // (a link cut or changed on its way)
  return o;
}

export function encode({ stage, hops, won, time, health, path, healths, board = [] }) {
  const part = h => clamp(Math.ceil(h * 100), 0, 100), length = Math.min(path.length, MOST), places = [], falling = [100];
  const put = p => places.push([clamp(Math.round(p[0] / UNIT), 0, 31), clamp(Math.round(p[1] / UNIT), 0, 127)]);
  for (let i = 0; i < length - 1; i += KEPT) put(path[i]); put(path[length - 1]);
  for (let i = 1; i * CALM < length; i++) falling.push(Math.min(falling.at(-1), part(healths[i * CALM / SECOND] ?? health)));
  const w = writer(); pass(w, { stage: Math.min(stage, 15), hops: clamp(hops, 0, 31), won: won ? 1 : 0, time: clamp(Math.round(time * 100), 0, 16383), health: part(health), length, places, healths: falling,
    board: board.slice(0, BOARD).map(b => ({ name: b.name, id: b.id, won: b.won ? 1 : 0, time: clamp(Math.round(b.time * 10), 0, 2047) })) });
  return w.text();
}
/// The run in a link's text, or null for anything that isn't one.
export function decode(text, stages = 15) {
  try {
    if (!text || text.length > 1500) return null;
    const o = pass(reader(text)); if (o.stage >= stages) return null;
    const board = o.board.map(b => ({ ...b, won: b.won === 1, time: b.time / 10 }));
    if (board.some(b => !b.name || b.name !== nickname(b.name))) return null;
    const p = o.places.map(q => q.map(v => v * UNIT)), path = [], healths = [], health = o.health / 100;
    for (let i = 0; i < o.length - 1; i++) {   // the places left out, on a curve through their neighbours
      const k = i / KEPT, b = p[Math.floor(k)], c = p[Math.ceil(k)];
      if (i % KEPT === 0) path.push(b); else if (i === o.length - 2) path.push([0, 1].map(a => (b[a] + c[a]) / 2));
      else { const a = p[Math.floor(k) - 1] ?? b, d = p[Math.ceil(k) + 1] ?? c; path.push([0, 1].map(j => (9 * (b[j] + c[j]) - a[j] - d[j]) / 16)); }
    }
    path.push(p.at(-1));
    for (let i = 0; i * SECOND < o.length; i++) { const k = i * SECOND / CALM, a = o.healths[Math.floor(k)], b = o.healths[Math.ceil(k)] ?? o.health; healths.push((a + b) / 200); }
    return { stage: o.stage, hops: o.hops, won: o.won === 1, time: o.time / 100, health, path, healths, board };
  } catch { return null; }
}
/// Where the ghost is at a step, or null once its run is over.
export function place(path, step) {
  const at = step / EVERY, i = Math.floor(at), a = path[i], b = path[i + 1];
  return !a || !b ? null : [a[0] + (b[0] - a[0]) * (at - i), a[1] + (b[1] - a[1]) * (at - i)];
}
/// The guardian's health in a run at a step; after its end, what was left.
export function healthAt({ path, healths, health }, step) {
  const second = EVERY * SECOND, end = (path.length - 1) * EVERY, i = Math.floor(step / second);
  if (step >= end || healths[i] === undefined) return health;
  const next = healths[i + 1] ?? health, to = Math.min(end, (i + 1) * second);
  return healths[i] + (next - healths[i]) * (step - i * second) / (to - i * second);
}
/// Above 0 when run `a` is better: a win beats any fall; the faster win, the longer stand.
export const compare = (a, b) => a.won !== b.won ? (a.won ? 1 : -1) : Math.sign(Math.round(a.time * 10) - Math.round(b.time * 10)) * (a.won ? -1 : 1);

/// What someone typed, as a board's name: plain capitals, digits, spaces and - . ' (é is E), ten at most.
export const nickname = text => text.normalize('NFD').replace(/[’‘]/g, "'").toUpperCase().replace(/[^A-Z0-9 .'-]/g, '').replace(/ +/g, ' ').trim().slice(0, LONGEST).trim();
/// Scores together, the best first; each person once, with their best.
export function merge(...lists) {
  const people = new Map();
  for (const b of lists.flat()) { const who = b.name + b.id, had = people.get(who); if (!had || compare(b, had) > 0) people.set(who, b); }
  return [...people.values()].sort((a, b) => compare(b, a));
}
