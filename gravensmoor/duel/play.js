import { load } from './core.js?v=8dffcc0004';
import * as sound from './sound.js?v=8dffcc0004';
import { EVERY, encode, decode, place, healthAt, compare, nickname, merge, BOARD, VERSION } from './duel.js?v=8dffcc0004';
const $ = id => document.getElementById(id), field = $('field'), canvas = document.querySelector('canvas'), g = canvas.getContext('2d', { alpha: false });
const W = 96, H = 208, STEP = 1 / 120, SPEED = 50;   // the field in game pixels, the simulation's step, Wren's speed
const params = new URLSearchParams(location.search);
// After "Try again" the files are fetched anew, past the browser's cache, in case what it kept was the trouble.
let fresh = false; try { fresh = !!sessionStorage.getItem('fresh'); sessionStorage.removeItem('fresh'); } catch {}
const get = async f => {
  const r = await fetch(f, { cache: fresh ? 'reload' : 'default' }); if (!r.ok) throw Error(f + ' ' + r.status);
  const parts = [], reader = r.body.getReader();
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); loading.got(value.length); }
  return new Blob(parts).arrayBuffer();
};

let game, pictures = [], playing = false, over = 0, owed = [0, 0], finger = null, last = 0, debt = 0, seed = Number(params.get('seed') ?? 1);
const rival = decode(location.hash.slice(1));   // a friend's run, when the page was opened from a challenge
// The Mist Wraith, unless the link or `?g=` says another (play.bin has only its art, pack.bin everyone's).
const stage = rival?.stage ?? (Number(params.get('g')) || 4) - 1, keys = new Set();
const ANDROID = /Android/i.test(navigator.userAgent);   // (no App Store there; Google Play's badge when the game is on it)
let steps = 0, path = [], healths = [], ghosting = false;
const best = { get: () => { if (best.now) return best.now; try { const b = decode(localStorage.getItem('best-' + stage)); return b; } catch { return null; } },
  set: v => { best.now = v; try { localStorage.setItem('best-' + stage, encode(v)); } catch {} } };
// The friends' board: every score this phone has seen in a link, and one's own best. No server: a link carries the best
// ten onwards, so boards meet where links do. `me` is this phone's name, once given, a number from 0 to 63, and the
// names it had before: a score under one of those, back in a friend's link, is still one's own and never sent on.
const kept = (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); return v ?? JSON.parse(localStorage.getItem(k)); } catch { return v ?? null; } };
let me = kept('me'), friends = merge(kept(`board${VERSION}-` + stage) ?? [], rival?.board ?? []).slice(0, 40); if (rival?.board.length) kept(`board${VERSION}-` + stage, friends);
const mine = () => { const b = best.get(); return b && { name: me?.name || 'YOU', id: me?.id ?? -1, won: b.won, time: b.time, me: true }; };
const others = () => friends.filter(b => !me || b.id !== me.id || ![me.name, ...me.was ?? []].includes(b.name));
function board(most = BOARD) {   // (a score of one's own that came back in a friend's link isn't a friend's)
  const all = merge(others(), mine() ?? []).map((b, i) => ({ ...b, rank: i + 1 })), i = all.findIndex(b => b.me);
  return i < most ? all.slice(0, most) : [...all.slice(0, most - 1), all[i]];
}
function scores() {   // one a row, as many as the card has room for (three at least), one's own always
  for (let most = BOARD; most >= 3; most--) {
    rows(most); const seen = [...$('card').children].filter(e => !e.hidden).map(e => e.getBoundingClientRect());
    if (seen.at(-1).bottom - seen[0].top <= $('card').clientHeight - 20) break;
  }
}
function rows(most) {
  const all = board(most), said = b => (b.won ? 'won ' : '') + b.time.toFixed(1);
  const name = Math.max(...all.map(b => b.name.length)), time = Math.max(...all.map(b => said(b).length)); $('board').hidden = all.length < 2;
  $('scores').replaceChildren(...all.map(b => { const row = document.createElement('li'); row.className = b.me ? 'me' : ''; row.textContent = `${String(b.rank).padStart(2)} ${b.name.padEnd(name)}  ${said(b).padStart(time)}`; return row; }));
}
// What the test counts: opened, played, ended, sent, with the link's hops. It goes nowhere until COUNT names a place
// that takes it (README.md).
const COUNT = '', tell = what => { if (COUNT) navigator.sendBeacon(COUNT, JSON.stringify({ what, hops: rival ? rival.hops + 1 : 0 })); };
const said = r => (r.won ? 'won in ' : 'lasted ') + r.time.toFixed(1) + ' s';

function fit() {
  const k = Math.min(innerWidth / W, innerHeight / H), px = Math.max(2, Math.min(12, Math.ceil(k * devicePixelRatio)));
  field.style.width = W * k + 'px'; field.style.height = H * k + 'px';
  canvas.width = W * px; canvas.height = H * px; field.k = k; g.k = px; g.imageSmoothingEnabled = false;
}
function picture(id) {
  if (pictures[id]) return pictures[id];
  const w = game.e.pictureWidth(id), h = game.e.pictureHeight(id), at = game.e.picture(id), c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(game.e.memory.buffer, at, w * h * 4).slice(), w, h), 0, 0);
  return pictures[id] = c;
}
function draw(dt) {
  const n = game.e.frame(dt), at = game.e.ops(), s = game.state().slice(), k = g.k, o = new Float32Array(game.e.memory.buffer, at, n * 9).slice();
  const sx = s[5] * k, sy = s[6] * k, flash = s[7];
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < o.length; i += 9) {
    const w = o[i + 3], h = o[i + 4], turn = o[i + 5], c = Math.cos(turn), z = Math.sin(turn), f = o[i + 6], img = picture(o[i]);
    g.globalAlpha = Math.max(0, Math.min(1, o[i + 7])); g.globalCompositeOperation = o[i + 8] ? 'lighter' : 'source-over';
    g.setTransform(k * c * f, k * z * f, -k * z, k * c, o[i + 1] * k + sx, o[i + 2] * k + sy);
    g.drawImage(img, -w / 2, -h / 2, w, h);
  }
  if (flash > 0.01) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = flash; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); }
  return s;
}
function hud(s) {
  $('time').textContent = s[1].toFixed(1);
  const i = document.querySelector('#bar i'); i.style.width = s[2] * 100 + '%';
  i.style.background = s[3] ? 'repeating-linear-gradient(90deg,#e6cc4d 0 9px,#000 9px 11px)' : s[4] >= 2 ? '#ff8c1a' : s[4] >= 1 ? '#ff5933' : '#f22';
  tip(s); if (!rival) return;   // the friend's fight at this same moment, under yours
  const theirs = healthAt(rival, steps), over = steps >= (rival.path.length - 1) * EVERY;
  document.querySelector('#theirs i').style.width = theirs * 100 + '%'; $('theirs').style.opacity = over ? 0.5 : 1;
  $('friend').textContent = over ? `Your friend ${said(rival)}` : `Your friend: ${Math.ceil(theirs * 100)}%`;
}
// The blacksmith's badge: what it is while it lies there, and what was taken, for a moment.
const WEAPONS = { 2: 'ember sling', 3: 'boomerang', 4: 'scepter' }; let offered = -1, told = 0;
function tip(s) {
  const at = $('tip'), badge = s[8];
  if (badge >= 0) {
    const [, , , x, y, r] = game.goals(); at.textContent = 'Grab the ' + WEAPONS[badge]; at.style.color = '#f4ead2'; at.hidden = false;
    at.style.left = Math.max(26, Math.min(W - 26, x)) * field.k + 'px'; at.style.top = (y + r + 5) * field.k + 'px';
  } else if (offered >= 0) { told = s[1] + 1.2; at.textContent = WEAPONS[s[9]].toUpperCase() + '!'; at.style.color = '#ffd966'; }
  else if (s[1] > told) at.hidden = true;
  offered = badge;
}
function input() {
  let x = (keys.has('ArrowRight') || keys.has('KeyD')) - (keys.has('ArrowLeft') || keys.has('KeyA'));
  let y = (keys.has('ArrowDown') || keys.has('KeyS')) - (keys.has('ArrowUp') || keys.has('KeyW'));
  if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
  // As the game's CASUAL: Wren follows the finger one to one, at his own top speed.
  if (!x && !y && Math.hypot(...owed) > 0.3) {
    const most = SPEED * STEP, d = Math.hypot(...owed), m = Math.min(1, d / most);
    x = owed[0] / d * m; y = owed[1] / d * m; owed[0] -= x * most; owed[1] -= y * most;
  }
  return [x, y];
}
function card({ over, title, big, note, go, send }) {
  $('over').textContent = over; $('title').textContent = title; $('big').textContent = big ?? ''; $('big').hidden = !big;
  $('note').textContent = note; $('go').textContent = go; $('go').hidden = false; $('card').hidden = false; $('sent').textContent = ''; $('link').hidden = true; $('ask').hidden = $('board').hidden = true;
  $('send').hidden = !send; $('send').textContent = send ?? ''; $('other').hidden = !send || !rival; $('store').hidden = !send || ANDROID; called(!!send);   // (the App Store after a fight only, never on the start screen)
}
function begin() {
  owed = [0, 0]; debt = 0; over = 0; $('card').hidden = $('tip').hidden = true; offered = -1; $('hud').hidden = false; playing = true; steps = 0; path = []; healths = []; ghosting = !!rival; tell('played');
  sound.music('guardian'); heard();   // (what the last fight left unplayed is dropped)
  game.e.begin(stage, seed); if (!params.has('seed')) seed = 1;   // every try is the same fight: only what you do differs
}
function finish(s) {
  playing = false; $('tip').hidden = true; tell('ended');
  const run = { stage, hops: rival ? rival.hops + 1 : 0, won: s[0] === 3, time: s[1], health: s[2], path, healths }, old = best.get();
  const better = !old || compare(run, old) > 0; if (better) best.set(run);
  const top = best.get(), against = rival && compare(run, rival), gap = rival && Math.abs(run.time - rival.time).toFixed(1);
  const duel = !rival ? '' : (against > 0 ? 'You beat your friend' : against < 0 ? 'Your friend is still ahead' : 'A draw with your friend')
    + (against && run.won === rival.won ? ` by ${gap} s. ` : `, who ${said(rival)}. `);
  card({ over: run.won ? 'You beat' : 'You lasted', title: run.won ? game.title : run.time.toFixed(1) + ' seconds', big: run.won ? run.time.toFixed(1) + ' s' : null,
    note: duel + (run.won ? '' : `${game.title} had ${Math.ceil(s[2] * 100)}% left. `) + (better ? 'Your best yet.' : `Your best: ${said(old)}.`),
    go: 'Try again', send: rival ? 'Send it back' : better ? 'Challenge a friend' : `Send your best (${top.time.toFixed(1)} s)` });
  scores();
}
// The link is the same either way: the page can't know who sent the challenge, so only the words differ.
let asking = null;
const called = on => { $('rename').hidden = !on || !me?.name; $('called').textContent = me?.name ?? ''; };
function share(back) {   // the first time, the name first; left empty, it goes without one
  if (me?.name) return send(back);
  ask({ back });
}
function ask(what) {   // for a link to send, or to change the name (`what.only`)
  asking = what; $('send').hidden = $('other').hidden = $('store').hidden = $('rename').hidden = $('link').hidden = true; $('sent').textContent = '';
  $('why').textContent = what.only ? 'Your name on the friends’ board, in the links you send from now on. Leave it empty for no name.' : 'Your name or nickname, for the friends’ board. Whoever gets the link sees it.';
  $('named').textContent = what.only ? 'Save' : 'Send'; $('name').value = me?.name ?? ''; $('ask').hidden = false; $('name').focus();
}
function named() {
  const name = nickname($('name').value), { back, only } = asking;
  if (name || me) me = kept('me', { name, id: me?.id ?? Math.floor(Math.random() * 64), was: [...new Set([...me?.was ?? [], me?.name])].filter(n => n && n !== name) });
  $('ask').hidden = true; $('send').hidden = false; $('store').hidden = ANDROID; $('other').hidden = !rival; called(true); scores(); if (!only) return send(back);
}
async function send(back) {
  const run = { ...best.get(), hops: rival ? rival.hops + 1 : 0, board: me?.name ? board() : others() }, url = location.origin + location.pathname + '#' + encode(run);
  const text = back ? `I ${said(run)}, you ${said(rival)}. Your turn:` : `I ${run.won ? 'beat' : 'lasted ' + run.time.toFixed(1) + ' s against'} the ${game.title}${run.won ? ' in ' + run.time.toFixed(1) + ' s' : ''}. Can you do better? My ghost fights beside you:`;
  try {
    if (navigator.share) await navigator.share({ text, url });
    else { await navigator.clipboard.writeText(text + ' ' + url); $('sent').textContent = 'Copied. Paste it to a friend.'; }
    tell(back ? 'back' : 'sent');
  } catch (e) {
    if (e.name === 'AbortError') return;   // (they closed the share sheet)
    // No sharing or copying outside https (the page tried from the Mac): the link to copy by hand.
    $('link').value = text + ' ' + url; $('link').hidden = false; $('link').focus(); $('link').select(); $('sent').textContent = 'Copy this to a friend:'; tell(back ? 'back' : 'sent');
  }
}
function follow() {   // one step's part of the duel: keep Wren's path, move the ghost
  if (steps % EVERY === 0 && game.state()[0] < 2) path.push([...game.look().slice(0, 2)]);
  if (steps % (EVERY * 5) === 0 && game.state()[0] < 2) healths.push(game.state()[2]);
  if (ghosting) { const at = place(rival.path, steps); if (at) game.e.ghost(...at); else { ghosting = false; game.e.ghostFell(); } }
  steps++;
}
function heard() { const n = game.e.heard(); return n ? new Uint8Array(game.e.memory.buffer, game.e.heardAt(), n).slice() : []; }
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  if (!game.started) return;
  if (playing) for (debt += dt; debt >= STEP; debt -= STEP) { const [x, y] = input(); follow(); game.e.step(x, y, 1); }
  const s = draw(dt); hud(s);
  if (playing) { heard().forEach(sound.play); if (s[0] >= 2 && !over) sound.music(s[0] === 3 ? 'victory' : null); }   // (a fall is silent, as in the game)
  if (playing && s[0] >= 2 && (over += dt) > (s[0] === 3 ? 1.6 : 1)) finish(s);
}

field.addEventListener('pointerdown', e => { if (playing) sound.wake();   // (a phone call can stop the sound until the next touch)
  if (playing && finger === null) { finger = { id: e.pointerId, x: e.clientX, y: e.clientY }; owed = [0, 0]; field.setPointerCapture(e.pointerId); } e.preventDefault(); });
field.addEventListener('pointermove', e => { if (finger?.id !== e.pointerId) return;
  owed[0] += (e.clientX - finger.x) / field.k; owed[1] += (e.clientY - finger.y) / field.k; finger.x = e.clientX; finger.y = e.clientY; });
for (const t of ['pointerup', 'pointercancel']) field.addEventListener(t, e => { if (finger?.id === e.pointerId) { finger = null; owed = [0, 0]; } });
let shown = 0; new MutationObserver(() => { if (!$('card').hidden) shown = performance.now(); }).observe($('card'), { attributes: true });
const start = () => { if (game && !playing && performance.now() - shown > 400) { game.started = true; sound.wake(); begin(); } };
const speaker = () => { $('mute').setAttribute('aria-pressed', sound.isMuted()); $('waves').style.display = sound.isMuted() ? 'none' : ''; $('cross').style.display = sound.isMuted() ? '' : 'none'; };
$('mute').addEventListener('pointerdown', e => e.stopPropagation());   // (not a finger that moves Wren)
$('mute').addEventListener('click', () => { sound.wake(); sound.mute(!sound.isMuted()); speaker(); $('mute').blur(); }); speaker();
document.addEventListener('visibilitychange', () => sound.pause(document.hidden));
$('go').addEventListener('click', start); $('send').addEventListener('click', () => share(!!rival)); $('other').addEventListener('click', () => share(false));
$('named').addEventListener('click', named); $('rename').addEventListener('click', () => ask({ only: true })); $('name').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') named(); }); $('ask').addEventListener('pointerdown', e => e.stopPropagation());
addEventListener('hashchange', () => location.reload());   // another challenge opened in the same tab
addEventListener('keydown', e => { if (e.repeat) return; keys.add(e.code); if (['Space', 'Enter'].includes(e.code) && !e.target.closest('button, a')) start(); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear()); addEventListener('resize', fit);
document.addEventListener('touchmove', e => { if (e.target.id !== 'link') e.preventDefault(); }, { passive: false });

try {
  fit();
  const t = performance.now(), [wasm, pack] = await Promise.all([get('Play.wasm?v=8dffcc0004'), get(stage === 3 ? 'play.bin?v=8dffcc0004' : 'pack.bin?v=8dffcc0004')]);
  loading.starting(); game = await load(wasm, pack); game.e.begin(stage, seed); game.title = game.name(); $('who').textContent = game.title;
  const how = 'Drag anywhere to move (or arrow keys). Wren shoots by himself.';
  if (rival) {
    $('friend').hidden = $('theirs').hidden = false;
    card({ over: 'A friend challenges you', title: game.title, big: rival.time.toFixed(1) + ' s',
      note: `${rival.won ? 'That’s how fast they won.' : 'That’s how long they lasted.'} Their ghost fights beside you. ${how}`, go: 'Fight' });
  } else card({ over: 'One guardian, one heart', title: game.title, note: 'How long can you last? ' + how, go: 'Fight' });
  loading.done(); tell('opened');
  game.started = true; window.ready = Math.round(performance.now() - t); requestAnimationFrame(t => { last = t; loop(t); });
  sound.prepare(game.module, pack);
} catch (e) { loading.failed(String(e)); console.error(e); }
