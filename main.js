import * as THREE from 'three';

// Tide Light Keeper
// A new game made for OpenGame Game Jam #1 (Dec 2026).
// Gather by day, build by dusk, defend the lighthouse through endless nights.

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };

const ISLAND_R = 25;
const DAY_LEN = 70;
const NIGHTS = [
  { basic: 10, fast: 0, brute: 0, boss: 0 },
  { basic: 12, fast: 4, brute: 0, boss: 0 },
  { basic: 12, fast: 6, brute: 4, boss: 0 },
  { basic: 16, fast: 8, brute: 6, boss: 0 },
  { basic: 16, fast: 10, brute: 9, boss: 1 },
];
const MON = {
  basic: { hp: 36, speed: 2.25, dmg: 5, r: 0.75, scale: 1.0, color: 0x33415e, eye: 0x7dd3fc, score: 100 },
  fast:  { hp: 24, speed: 3.7,  dmg: 3, r: 0.55, scale: 0.72, color: 0x14532d, eye: 0xa3e635, score: 130 },
  brute: { hp: 150, speed: 1.45, dmg: 12, r: 1.15, scale: 1.65, color: 0x4c1d95, eye: 0xf472b6, score: 300 },
  boss:  { hp: 950, speed: 1.15, dmg: 26, r: 2.0, scale: 3.0, color: 0x2e1065, eye: 0xff3860, score: 2000 },
};
const BUILD_DEFS = [
  { id: 'barricade', key: '1', name: 'Barricade', icon: '🪵', desc: 'Blocks fog-creatures. Click a pad.', cost: { wood: 8 } },
  { id: 'lamp', key: '2', name: 'Oil Lamp Turret', icon: '🏮', desc: 'Auto-shoots in range. Click a pad.', cost: { wood: 6, stone: 4, oil: 3 } },
  { id: 'lighthouse', key: '3', name: 'Lighthouse Light', icon: '🔦', desc: 'Wider light, burns harder. Instant.', cost: { stone: 10, oil: 6 } },
  { id: 'keeper', key: '4', name: 'Keeper Training', icon: '🧑', desc: '+flare damage & speed, heal. Instant.', cost: { stone: 6, oil: 5 } },
];

// ---------- endless scaling ----------
// Nights 1-5 keep the original table/balance. From night 6 on, counts grow
// (concurrent-alive cap protects performance), HP compounds ~18%/night,
// damage ~8%/night, speed creeps up to a cap, and a boss returns every
// 5 nights with extra scaling. Rewards scale so upgrades stay affordable.
const MAX_ALIVE = 42;
function nightComposition(n) {
  if (n <= 5) return { ...NIGHTS[n - 1] };
  const d = n - 5;
  return {
    basic: Math.min(16 + d * 2, 42),
    fast: Math.min(10 + d * 2, 32),
    brute: Math.min(9 + d * 2, 30),
    boss: n % 5 === 0 ? Math.min(1 + Math.floor((n - 5) / 10), 3) : 0,
  };
}
function monsterScaling(n, type) {
  const hpMul = n <= 5 ? 1 + (n - 1) * 0.13 : 1.52 * Math.pow(1.18, n - 5);
  const bossTier = type === 'boss' ? Math.max(0, Math.floor(n / 5) - 1) : 0;
  return {
    hpMul: hpMul * Math.pow(1.35, bossTier),
    dmgMul: (n <= 5 ? 1 : Math.pow(1.08, n - 5)) * Math.pow(1.25, bossTier),
    speedMul: Math.min(1.35, 1 + Math.max(0, n - 5) * 0.015),
    scoreMul: 1 + Math.max(0, n - 1) * 0.15,
  };
}
const dropScale = n => 1 + Math.max(0, n - 5) * 0.28; // monster drop amounts
function dawnSalvage(n) { // n = night just survived; night 1 = original 6/4/3
  return { wood: 6 + Math.floor((n - 1) * 1.6), stone: 4 + Math.floor((n - 1) * 1.2),
    oil: 3 + Math.floor((n - 1) * 0.9) };
}
const nodeYield = type => NODE_TYPES[type].yield + Math.floor((S.night - 1) / 2);

// ---------- i18n: EN (all English, no Chinese) / zh-TW ----------
const I18N = {
  en: {
    docTitle: 'Tide Light Keeper', title: 'TIDE LIGHT KEEPER', subtitle: 'KEEP THE LIGHT BURNING',
    tagline: 'Gather by day. Build by dusk. When the fog comes in from the sea, your lighthouse light is the only safe ground on the island.<br><b>Survive endless nights — how long can you hold the light?</b>',
    play: '▶  Play', how: 'How to Play',
    howto: '<b>☀️ Day:</b> walk to driftwood, rocks and oil barrels and press <kbd>E</kbd> to gather. Spend resources on the build bar (<kbd>1</kbd>–<kbd>4</kbd>), then click a glowing build pad — or stand by it and press <kbd>E</kbd>. Every upgrade is endless: levels, costs and power keep growing.<br><b>🏗️ Build:</b> barricades block the fog-creatures, oil lamps shoot on their own, and lighthouse upgrades widen the light that slows and burns them.<br><b>🌙 Night:</b> the keeper <b>auto-fires</b> at creatures inside flare range (faint ring) — no clicking needed. Toggle with <kbd>F</kbd>; manual <kbd>Click</kbd>/<kbd>Space</kbd> still overrides toward the mouse. Nights never end: creatures grow stronger, a boss returns every 5 nights. If the lighthouse falls, the island goes dark.<br><b>⌨️ Keys:</b> <kbd>WASD</kbd> move · <kbd>N</kbd> start night early · <kbd>G</kbd> AUTO next night (5 s countdown after dawn) · <kbd>P</kbd>/<kbd>Esc</kbd> pause · <kbd>M</kbd> mute · <kbd>R</kbd> restart after the run ends.',
    wood: 'Wood', stone: 'Stone', oil: 'Oil', flare: 'Flare', light: 'Light', range: 'Range',
    lighthouse: '🏮 Lighthouse', keeper: '🧑 Keeper', boss: '🌫️ The Fogmother',
    respawn: 'respawn {s}s', day: '☀️ DAY {n}', night: '🌙 NIGHT {n}', remaining: '🌫️ {n} remaining',
    objBuild: 'Click a glowing pad to build — right-click / Esc to cancel',
    objDay: 'Gather (E) and build (1–4) before dark. Night {n} is coming.',
    objNight: 'Defend the lighthouse! Creatures slow and burn inside the light.',
    startNight: '🌙 Start Night (N)', pause: '⏸ Pause', sound: '🔊 Sound', muted: '🔇 Muted',
    hintTitle: '⌨ Controls',
    hintRows: [['WASD', 'Move'], ['E', 'Gather / build'], ['1–4', 'Select build'],
      ['F', 'Auto-fire on/off'], ['Click', 'Manual fire'], ['N', 'Start night'],
      ['G', 'AUTO next night'], ['P / Esc', 'Pause'], ['M', 'Mute'], ['Wheel', 'Zoom']],
    paused: 'Paused', pauseText: 'The fog waits for no one — well, except now.',
    resume: '▶ Resume', restartRun: '↻ Restart Run', again: '↻ Play Again (R)',
    score: 'Score', nightsSurvived: 'Nights survived', banished: 'Creatures banished', buildingsBuilt: 'Buildings built', bestNight: 'Best nights',
    noneBuilt: '— none built —',
    build: {
      barricade: { name: 'Barricade', card: 'Barricade',
        desc: 'Blocks creatures.\nClick a glowing pad.', descBuilt: 'Blocks creatures.\nClick built one: upgrade.' },
      lamp: { name: 'Oil Lamp Turret', card: 'Turret',
        desc: 'Auto-shoots in range.\nClick a glowing pad.', descBuilt: 'Auto-shoots in range.\nClick built one: upgrade.' },
      lighthouse: { name: 'Lighthouse Light', card: 'Lighthouse',
        desc: 'Wider, hotter light.\nInstant upgrade.' },
      keeper: { name: 'Keeper Training', card: 'Keeper',
        desc: 'Stronger flare, heal.\nInstant upgrade.' },
    },
    lightDesc: 'Radius {r1} → {r2}\nBurn {d1} → {d2}/s\nRepair +{h}',
    flareDesc: 'DMG {d1} → {d2}\nRange {r1} → {r2}{splash}\nHeal 40',
    splash: ' · splash', upgradeHint: '',
    needMore: 'need {n} more {name}', notEnough: 'Not enough: {x}',
    promptUpgrade: '<b>E</b> — Upgrade {name} Lv.{a} → Lv.{b} · {cost}',
    promptBuild: '<b>E</b> — Build {icon} {name} here · {cost}',
    promptGather: '<b>E</b> — Gather {icon} {name} <b>+{y}</b> · {left} left · you have {have}',
    gathering: 'Gathering {icon} {name} +{y}…',
    bossRises: '🌫️ The Fogmother rises from the sea!',
    bossPortal: '🌫️ A huge portal tears open — The Fogmother is coming!',
    lightUp: '🔦 Lighthouse light Lv {n} — wider, hotter', repaired: '🏮 Lighthouse repaired +60',
    flareUp: '🔥 Flare Lv {n} — DMG {d}, bigger brighter shot!',
    upgradeNeeds: 'Upgrade needs {cost} — {missing}',
    needCost: 'Need {cost} — {missing}', upgradedTo: '{icon} {name} upgraded to Lv {n}',
    builtToast: '{icon} {name} built!', nightComing: '🌙 Night {n} — the fog is coming…',
    dawn: '☀️ Dawn! Night {n} survived. Salvage +🪵{w} 🪨{s} 🛢️{o}',
    milestone5: '🏆 Five nights held! The fog keeps coming — endless nights begin. Salvage +🪵{w} 🪨{s} 🛢️{o}',
    stronger: '🌫️ Night {n} — the fog creatures grow stronger…',
    winTitle: '☀️ Dawn Breaks — You Held the Light', loseTitle: '🌫️ The Light Went Out',
    winText: 'The lamp still burns. Ships on the horizon turn safely for home.',
    loseText: 'The lighthouse fell on night {n}. You survived {done} night(s) — best: {best}. Gather more, build earlier, and try again.',
    day1: '☀️ Day 1 — gather and build before dark!', clickPad: 'Click a glowing build pad',
    bossBanished: '☀️ The Fogmother is banished!',
    keeperDown: '💫 The keeper is down — relighting at the lighthouse…', backUp: '🧑 Back on your feet!',
    destroyedBarricade: '💥 A barricade was destroyed!', destroyedLamp: '💥 A lamp turret was destroyed!',
    langBtn: '🌐 EN ▸ ZH',
    autoFireOn: '🎯 Auto-fire: ON (F)', autoFireOff: '🎯 Auto-fire: OFF (F)',
    autoNightOn: '🔁 AUTO night: ON (G)', autoNightOff: '🔁 AUTO night: OFF (G)',
    autoFireToastOn: '🎯 Auto-fire ON — keeper shoots in range', autoFireToastOff: '🎯 Auto-fire OFF — Click / Space to shoot',
    autoNightToastOn: '🔁 AUTO night ON — next night starts 5 s after dawn', autoNightToastOff: '🔁 AUTO night OFF',
    objAuto: '🔁 Next night in {s} s — gather / build / upgrade now!',
    crashTitle: 'The light flickered out',
    crashText: 'Something went wrong and the game froze. Reload to restart the run — sorry about that.',
    crashReload: '↻ Reload',
  },
  zh: {
    docTitle: '燈塔守夜人', title: '燈塔守夜人', subtitle: '守 住 燈 光',
    tagline: '白天採集，黃昏建造。當霧從海上湧來，燈塔的光是島上唯一的安全之地。<br><b>無限夜晚，你能守住燈光多久？</b>',
    play: '▶  開始遊戲', how: '玩法說明',
    howto: '<b>☀️ 白天：</b>走到漂流木、岩石和油桶旁，按 <kbd>E</kbd> 採集。用下方建造欄（<kbd>1</kbd>–<kbd>4</kbd>）花資源，再點發光的建造點，或站在旁邊按 <kbd>E</kbd>。所有升級都能無限成長：等級、成本與威力一直增加。<br><b>🏗️ 建造：</b>路障擋住霧怪，油燈砲台自動射擊，升級燈塔能擴大光圈，讓霧怪變慢並持續燃燒。<br><b>🌙 夜晚：</b>守夜人會<b>自動射擊</b>射程（淡色光圈）內的霧怪，不用點擊。按 <kbd>F</kbd> 切換；<kbd>Click</kbd>/<kbd>Space</kbd> 仍可手動朝滑鼠方向射擊。夜晚無限延伸：霧怪越來越強，每 5 夜霧之母回歸。燈塔倒下，整座島就會陷入黑暗。<br><b>⌨️ 按鍵：</b><kbd>WASD</kbd> 移動 · <kbd>N</kbd> 提早入夜 · <kbd>G</kbd> 自動下一夜（天亮後倒數 5 秒）· <kbd>P</kbd>/<kbd>Esc</kbd> 暫停 · <kbd>M</kbd> 靜音 · <kbd>R</kbd> 結束後重開。',
    wood: '木材', stone: '石頭', oil: '燃油', flare: '訊號彈', light: '燈光', range: '射程',
    lighthouse: '🏮 燈塔', keeper: '🧑 守夜人', boss: '🌫️ 霧之母',
    respawn: '重生 {s} 秒', day: '☀️ 第 {n} 天', night: '🌙 第 {n} 夜', remaining: '🌫️ 還剩 {n} 隻',
    objBuild: '點發光的建造點來建造 — 右鍵 / Esc 取消',
    objDay: '天黑前採集（E）和建造（1–4）。第 {n} 夜快來了。',
    objNight: '守住燈塔！霧怪在光圈裡會變慢並燃燒。',
    startNight: '🌙 開始夜晚 (N)', pause: '⏸ 暫停', sound: '🔊 音效', muted: '🔇 靜音',
    hintTitle: '⌨ 操作教學',
    hintRows: [['WASD', '移動'], ['E', '採集 / 建造'], ['1–4', '選擇建造'],
      ['F', '自動射擊開關'], ['Click', '手動射擊'], ['N', '開始夜晚'],
      ['G', '自動下一夜'], ['P / Esc', '暫停'], ['M', '靜音'], ['滾輪', '縮放']],
    paused: '已暫停', pauseText: '霧不會等任何人 — 好吧，這次例外。',
    resume: '▶ 繼續', restartRun: '↻ 重新開始', again: '↻ 再玩一次 (R)',
    score: '分數', nightsSurvived: '撐過的夜晚', banished: '驅散的霧怪', buildingsBuilt: '建造的建築', bestNight: '最佳紀錄（夜）',
    noneBuilt: '— 尚未建造 —',
    build: {
      barricade: { name: '路障', card: '路障',
        desc: '擋住霧怪。\n點發光建造點。', descBuilt: '擋住霧怪。\n點已建路障可升級。' },
      lamp: { name: '油燈砲台', card: '油燈砲台',
        desc: '範圍內自動射擊。\n點發光建造點。', descBuilt: '範圍內自動射擊。\n點已建砲台可升級。' },
      lighthouse: { name: '燈塔光', card: '燈塔光',
        desc: '光圈更寬、燃燒更強。\n立即升級。' },
      keeper: { name: '守夜人訓練', card: '守夜人訓練',
        desc: '訊號彈更強並回復。\n立即升級。' },
    },
    lightDesc: '半徑 {r1} → {r2}\n燃燒 {d1} → {d2}/秒\n修理 +{h}',
    flareDesc: '傷害 {d1} → {d2}\n射程 {r1} → {r2}{splash}\n回復 40',
    splash: '・濺射', upgradeHint: '',
    needMore: '還缺 {n} {name}', notEnough: '資源不足：{x}',
    promptUpgrade: '<b>E</b> — 升級{name} Lv.{a} → Lv.{b} · {cost}',
    promptBuild: '<b>E</b> — 在這裡建造 {icon} {name} · {cost}',
    promptGather: '<b>E</b> — 採集 {icon} {name} <b>+{y}</b> · 還剩 {left} 次 · 你有 {have}',
    gathering: '採集中 {icon} {name} +{y}…',
    bossRises: '🌫️ 霧之母從海裡升起了！',
    bossPortal: '🌫️ 巨大傳送門撕開了 — 霧之母來了！',
    lightUp: '🔦 燈塔光 Lv {n} — 更寬、更熱', repaired: '🏮 燈塔已修理 +60',
    flareUp: '🔥 訊號彈 Lv {n} — 傷害 {d}，彈體更大更亮！',
    upgradeNeeds: '升級需要 {cost} — {missing}',
    needCost: '需要 {cost} — {missing}', upgradedTo: '{icon} {name} 已升級到 Lv {n}',
    builtToast: '{icon} {name} 建好了！', nightComing: '🌙 第 {n} 夜 — 霧來了…',
    dawn: '☀️ 天亮了！撐過第 {n} 夜。回收 +🪵{w} 🪨{s} 🛢️{o}',
    milestone5: '🏆 守住五夜了！霧還會繼續來 — 無限夜晚開始。回收 +🪵{w} 🪨{s} 🛢️{o}',
    stronger: '🌫️ 第 {n} 夜 — 霧怪變得更強了…',
    winTitle: '☀️ 天亮了 — 你守住了燈光', loseTitle: '🌫️ 燈光熄滅了',
    winText: '燈還亮著。海平線上的船，平安轉向回家的方向。',
    loseText: '燈塔在第 {n} 夜倒下了。你撐過了 {done} 夜 — 最佳紀錄 {best} 夜。多採集、早點建造，再試一次。',
    day1: '☀️ 第 1 天 — 天黑前採集和建造！', clickPad: '點一個發光的建造點',
    bossBanished: '☀️ 霧之母被驅散了！',
    keeperDown: '💫 守夜人倒下了 — 在燈塔重新點燈…', backUp: '🧑 站起來了！',
    destroyedBarricade: '💥 一座路障被摧毀了！', destroyedLamp: '💥 一座油燈砲台被摧毀了！',
    langBtn: '🌐 中文 ▸ EN',
    autoFireOn: '🎯 自動射擊：開 (F)', autoFireOff: '🎯 自動射擊：關 (F)',
    autoNightOn: '🔁 自動下一夜：開 (G)', autoNightOff: '🔁 自動下一夜：關 (G)',
    autoFireToastOn: '🎯 自動射擊開啟 — 射程內自動開火', autoFireToastOff: '🎯 自動射擊關閉 — Click / Space 手動射擊',
    autoNightToastOn: '🔁 自動下一夜開啟 — 天亮後 5 秒自動入夜', autoNightToastOff: '🔁 自動下一夜關閉',
    objAuto: '🔁 {s} 秒後自動入夜 — 趕快採集／建造／升級！',
    crashTitle: '燈光閃爍熄滅了',
    crashText: '遊戲發生錯誤凍結了。重新載入即可重開這一局，抱歉。',
    crashReload: '↻ 重新載入',
  },
};
let lang = 'en';
try {
  const saved = localStorage.getItem('tide-light-lang');
  lang = (saved === 'zh' || saved === 'en') ? saved
    : ((navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en');
} catch (e) { lang = 'en'; }
const L = () => I18N[lang];
const t = (key, vars = {}) => String(L()[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const resName = k => L()[k];
const buildName = def => L().build[def.id].name;

let crashed = false; // set by crash guard at bottom; declared early for applyLang
const loadPref = (key, dflt) => { try { const v = localStorage.getItem(key);
  return v === null ? dflt : v === '1'; } catch (e) { return dflt; } };
let bestNights = 0;
try { bestNights = Math.max(0, parseInt(localStorage.getItem('tide-light-best-nights') || '0', 10) || 0); } catch (e) {}
const S = {
  mode: 'title', phase: 'day', night: 1, timer: DAY_LEN, elapsed: 0,
  res: { wood: 18, stone: 10, oil: 6 },
  lhHp: 300, lhMax: 300, plHp: 100, plMax: 100,
  lightR: 10.5, lightDps: 5, lhLevel: 0, keeperLevel: 0,
  flareDmg: 24, flareRange: 13, playerSpeed: 7.2,
  autoFire: loadPref('tide-light-auto-fire', true),   // default ON (Jimmy: no clicking)
  autoNight: loadPref('tide-light-auto-night', false), // default OFF, opt-in AUTO
  autoCountdown: null, dayTimerBeforeAuto: DAY_LEN,
  kills: 0, built: 0, score: 0, nightsDone: 0,
  spawnQueue: [], spawnT: 0, boss: null, buildMode: null,
  gather: null, respawnT: 0, muted: false, dayBlend: 1, // 1=day 0=night
};

// ---------- audio (synthesized, starts on first gesture) ----------
let AC = null, master = null;
function initAudio() {
  if (AC) { AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = S.muted ? 0 : 0.5; master.connect(AC.destination);
    // gentle looping waves: filtered noise with slow gain LFO
    const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    const g = AC.createGain(); g.gain.value = 0.05;
    const lfo = AC.createOscillator(); lfo.frequency.value = 0.09;
    const lfoG = AC.createGain(); lfoG.gain.value = 0.028;
    lfo.connect(lfoG); lfoG.connect(g.gain);
    src.connect(f); f.connect(g); g.connect(master); src.start(); lfo.start();
  } catch (e) { /* audio is optional */ }
}
let activeTones = 0;
const TONE_CAP = 24; // hard cap: night-5 turret/hit spam must never pile up audio nodes
function tone(freq, dur, type = 'sine', vol = 0.16, slide = 0) {
  if (!AC || S.muted || activeTones >= TONE_CAP) return;
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master);
  activeTones++;
  o.onended = () => { activeTones--; try { o.disconnect(); g.disconnect(); } catch (e) {} };
  o.start(t); o.stop(t + dur + 0.02);
}
const lastToneAt = {};
function toneThrottled(key, minMs, ...args) {
  const now = performance.now();
  if (lastToneAt[key] && now - lastToneAt[key] < minMs) return;
  lastToneAt[key] = now; tone(...args);
}
const sfx = {
  shoot: () => toneThrottled('shoot', 55, 720, 0.14, 'triangle', 0.10, -420),
  hit: () => toneThrottled('hit', 65, 190, 0.08, 'square', 0.05, -70),
  die: () => { tone(320, 0.28, 'sawtooth', 0.07, -240); },
  gather: () => { tone(520, 0.1, 'sine', 0.12); setTimeout(() => tone(780, 0.12, 'sine', 0.12), 70); },
  build: () => { tone(160, 0.12, 'triangle', 0.18); setTimeout(() => tone(240, 0.14, 'triangle', 0.16), 80); },
  hurt: () => tone(130, 0.2, 'sawtooth', 0.13, -50),
  dawn: () => [392, 523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.13), i * 130)),
  night: () => [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'sine', 0.13), i * 180)),
  denied: () => tone(140, 0.16, 'square', 0.08),
  portal: () => tone(180, 0.55, 'sine', 0.07, 320),
  explosion: () => tone(90, 0.35, 'sawtooth', 0.10, -55),
  upgrade: () => [659, 880, 1175].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.12), i * 90)),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.55, 'triangle', 0.15), i * 160)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.6, 'sine', 0.14), i * 220)),
};

// ---------- renderer / scene (fixed light set, capped pixel ratio) ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fc7dd);
scene.fog = new THREE.FogExp2(0x8fc7dd, 0.0075);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 260);
let zoom = 1;

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x2c4a3a, 0.95); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d0, 2.0);
sun.position.set(24, 38, 14); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -32; sun.shadow.camera.right = 32; sun.shadow.camera.top = 32; sun.shadow.camera.bottom = -32;
sun.shadow.camera.far = 110; scene.add(sun);
const lhLight = new THREE.PointLight(0xffb84d, 900, 60, 1.9); lhLight.position.set(0, 11.5, 0); scene.add(lhLight);
const playerLight = new THREE.PointLight(0xffd166, 60, 13, 1.8); scene.add(playerLight);

const M = {
  grass: new THREE.MeshStandardMaterial({ color: 0x3f7d4e, roughness: 1, flatShading: true }),
  sand: new THREE.MeshStandardMaterial({ color: 0xe3cf9e, roughness: 1, flatShading: true }),
  rockSide: new THREE.MeshStandardMaterial({ color: 0x5b6672, roughness: 1, flatShading: true }),
  sea: new THREE.MeshStandardMaterial({ color: 0x14607e, roughness: 0.55, metalness: 0.05, transparent: true, opacity: 0.94 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1, flatShading: true }),
  pine: new THREE.MeshStandardMaterial({ color: 0x1f5c40, roughness: 1, flatShading: true }),
  stone: new THREE.MeshStandardMaterial({ color: 0x8a94a0, roughness: 1, flatShading: true }),
  white: new THREE.MeshStandardMaterial({ color: 0xf6efe0, roughness: 0.8, flatShading: true }),
  red: new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.8, flatShading: true }),
  dark: new THREE.MeshStandardMaterial({ color: 0x26313d, roughness: 0.9, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9a6b3f, roughness: 1, flatShading: true }),
  lampGlow: new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffaa22, emissiveIntensity: 2.4 }),
  pad: new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xcc8800, emissiveIntensity: 0.55, transparent: true, opacity: 0.75 }),
};
function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = false) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  if (shadow) { m.castShadow = true; m.receiveShadow = true; }
  return m;
}

// island + sea
const island = mesh(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R * 0.72, 3.2, 36), M.rockSide, 0, -1.6, 0);
island.receiveShadow = true; scene.add(island);
const grass = mesh(new THREE.CircleGeometry(ISLAND_R - 0.4, 36), M.grass, 0, 0.02, 0);
grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; scene.add(grass);
const sand = mesh(new THREE.RingGeometry(ISLAND_R - 3.2, ISLAND_R + 0.6, 36), M.sand, 0, 0.04, 0);
sand.rotation.x = -Math.PI / 2; sand.receiveShadow = true; scene.add(sand);
const sea = mesh(new THREE.CircleGeometry(130, 40), M.sea, 0, -1.15, 0);
sea.rotation.x = -Math.PI / 2; scene.add(sea);
const foam = mesh(new THREE.RingGeometry(ISLAND_R + 0.4, ISLAND_R + 2.2, 40),
  new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide }), 0, -0.95, 0);
foam.rotation.x = -Math.PI / 2; scene.add(foam);

// stars + moon (fade in at night)
const starGeo = new THREE.BufferGeometry();
{ const p = new Float32Array(600 * 3);
  for (let i = 0; i < 600; i++) { const a = rand(0, Math.PI * 2), e = rand(0.25, 1.35), r = 115;
    p[i * 3] = Math.cos(a) * Math.cos(e) * r; p[i * 3 + 1] = Math.sin(e) * r; p[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r; }
  starGeo.setAttribute('position', new THREE.BufferAttribute(p, 3)); }
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.85, transparent: true, opacity: 0, fog: false });
scene.add(new THREE.Points(starGeo, starMat));
const moonMat = new THREE.MeshBasicMaterial({ color: 0xf4f0d8, transparent: true, opacity: 0, fog: false });
const moon = mesh(new THREE.CircleGeometry(5, 24), moonMat, -52, 44, -82); moon.lookAt(0, 8, 30); scene.add(moon);

// instanced pines + decorative rocks (few draw calls)
{
  const dummy = new THREE.Object3D();
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.24, 1.1, 6), M.trunk, 30);
  const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(1.15, 3.1, 7), M.pine, 30);
  let placed = 0, guard = 0;
  while (placed < 30 && guard++ < 500) {
    const a = rand(0, Math.PI * 2), r = rand(15.5, 22.5), x = Math.cos(a) * r, z = Math.sin(a) * r;
    dummy.position.set(x, 0.55, z); dummy.rotation.set(0, rand(0, 6), 0); const s = rand(0.8, 1.35); dummy.scale.set(s, s, s);
    dummy.updateMatrix(); trunks.setMatrixAt(placed, dummy.matrix);
    dummy.position.y = 0.55 + 2.0 * s; dummy.updateMatrix(); crowns.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  crowns.castShadow = true; scene.add(trunks, crowns);
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.8), M.stone, 22);
  for (let i = 0; i < 22; i++) { const a = rand(0, Math.PI * 2), r = rand(13, 23.5);
    dummy.position.set(Math.cos(a) * r, 0.25, Math.sin(a) * r); dummy.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    const s = rand(0.45, 1.25); dummy.scale.set(s, s * 0.75, s); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix); }
  rocks.castShadow = true; scene.add(rocks);
}

// ---------- lighthouse ----------
const lighthouse = new THREE.Group(); scene.add(lighthouse);
{
  const base = mesh(new THREE.CylinderGeometry(2.6, 3.1, 1.0, 10), M.stone, 0, 0.5, 0, true); lighthouse.add(base);
  const bands = [[2.05, 1.82, M.white], [1.82, 1.62, M.red], [1.62, 1.44, M.white], [1.44, 1.28, M.red]];
  bands.forEach((b, i) => lighthouse.add(mesh(new THREE.CylinderGeometry(b[1], b[0], 2.05, 12), b[2], 0, 2.0 + i * 2.05, 0, true)));
  lighthouse.add(mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.35, 12), M.dark, 0, 10.35, 0, true));
  lighthouse.add(mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.5, 8),
    new THREE.MeshStandardMaterial({ color: 0xffe9b0, emissive: 0xffbb33, emissiveIntensity: 1.6, transparent: true, opacity: 0.92 }), 0, 11.25, 0));
  lighthouse.add(mesh(new THREE.ConeGeometry(1.55, 1.5, 10), M.red, 0, 12.75, 0, true));
  const door = mesh(new THREE.BoxGeometry(0.9, 1.7, 0.18), M.dark, 0, 1.35, 2.32); lighthouse.add(door);
}
const beamMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const beams = new THREE.Group(); beams.position.y = 11.25; scene.add(beams);
for (const dir of [1, -1]) {
  const cone = new THREE.Mesh(new THREE.ConeGeometry(4.6, 30, 18, 1, true), beamMat);
  cone.rotation.z = dir * Math.PI / 2 - 0.10 * dir; cone.position.x = dir * 15; beams.add(cone);
}
const lightRing = mesh(new THREE.RingGeometry(0.94, 1.0, 48),
  new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }), 0, 0.09, 0);
lightRing.rotation.x = -Math.PI / 2; scene.add(lightRing);
const lightDisc = mesh(new THREE.CircleGeometry(1, 48),
  new THREE.MeshBasicMaterial({ color: 0xffc65c, transparent: true, opacity: 0.10, depthWrite: false }), 0, 0.07, 0);
lightDisc.rotation.x = -Math.PI / 2; scene.add(lightDisc);

// ---------- player ----------
const player = new THREE.Group(); scene.add(player);
const P = { pos: new THREE.Vector3(4.5, 0, 5.5), vel: new THREE.Vector3(), face: 0, shootCd: 0, walkT: 0 };
{
  const coat = mesh(new THREE.CylinderGeometry(0.34, 0.52, 1.05, 9),
    new THREE.MeshStandardMaterial({ color: 0xf2b134, roughness: 0.9, flatShading: true }), 0, 0.72, 0, true);
  const head = mesh(new THREE.SphereGeometry(0.33, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xf2c49b, roughness: 0.8 }), 0, 1.55, 0, true);
  const hat = mesh(new THREE.ConeGeometry(0.46, 0.55, 10),
    new THREE.MeshStandardMaterial({ color: 0x1d4e5f, roughness: 0.9, flatShading: true }), 0, 1.92, 0, true);
  const scarf = mesh(new THREE.TorusGeometry(0.3, 0.11, 8, 14),
    new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 1 }), 0, 1.3, 0);
  scarf.rotation.x = Math.PI / 2;
  const lantern = mesh(new THREE.BoxGeometry(0.3, 0.38, 0.3), M.lampGlow, 0.55, 0.95, 0.25);
  player.add(coat, head, hat, scarf, lantern);
  player.scale.setScalar(1.28);
}

// keeper auto-fire range ring (faint, follows the keeper)
const rangeRing = mesh(new THREE.RingGeometry(0.982, 1.0, 56),
  new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
  P.pos.x, 0.12, P.pos.z);
rangeRing.rotation.x = -Math.PI / 2; scene.add(rangeRing);

// ---------- gather nodes ----------
const NODE_TYPES = {
  wood: { label: 'Driftwood', yield: 7, color: 0x9a6b3f },
  stone: { label: 'Stone', yield: 6, color: 0x8a94a0 },
  oil: { label: 'Oil Barrel', yield: 5, color: 0x2f6f8f },
};
const nodes = [];
function makeNode(type, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  if (type === 'wood') {
    for (let i = 0; i < 3; i++) { const log = mesh(new THREE.CylinderGeometry(0.22, 0.26, 2.4, 7), M.wood, rand(-0.4, 0.4), 0.26 + i * 0.18, rand(-0.4, 0.4), true);
      log.rotation.set(Math.PI / 2, 0, rand(0, Math.PI)); g.add(log); }
  } else if (type === 'stone') {
    for (let i = 0; i < 3; i++) { const r = mesh(new THREE.DodecahedronGeometry(rand(0.55, 0.95)), M.stone, rand(-0.6, 0.6), 0.45, rand(-0.6, 0.6), true);
      r.rotation.set(rand(0, 3), rand(0, 3), 0); g.add(r); }
  } else {
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x2f6f8f, roughness: 0.6, flatShading: true });
    for (let i = 0; i < 2; i++) { const b = mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.05, 10), barrelMat, i * 0.95 - 0.45, 0.53, rand(-0.2, 0.2), true); g.add(b);
      g.add(mesh(new THREE.TorusGeometry(0.47, 0.05, 6, 16), M.lampGlow, b.position.x, 0.85, b.position.z)).children; }
    g.children.forEach(c => { if (c.geometry && c.geometry.type === 'TorusGeometry') c.rotation.x = Math.PI / 2; });
  }
  // floating marker so nodes read at a glance
  const marker = mesh(new THREE.OctahedronGeometry(0.28),
    new THREE.MeshBasicMaterial({ color: type === 'wood' ? 0xd9a05b : type === 'stone' ? 0xcbd5e1 : 0x7dd3fc }), 0, 2.1, 0);
  g.add(marker); scene.add(g);
  const node = { type, x, z, charges: 2, group: g, marker };
  nodes.push(node); return node;
}
{
  const spots = [];
  const plan = ['wood','wood','wood','wood','wood','stone','stone','stone','stone','oil','oil','oil'];
  plan.forEach((type, i) => {
    const a = (i / plan.length) * Math.PI * 2 + rand(-0.15, 0.15);
    const r = (i % 2 === 0) ? rand(16.5, 20.5) : rand(12.5, 15.5);
    const x = Math.cos(a) * r, z = Math.sin(a) * r; spots.push([x, z]); makeNode(type, x, z);
  });
}

// ---------- build pads & buildings ----------
const pads = [];
{
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const r = i % 2 === 0 ? 9.5 : 13.5;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const ring = mesh(new THREE.RingGeometry(1.25, 1.55, 24), M.pad.clone(), x, 0.1, z);
    ring.rotation.x = -Math.PI / 2; scene.add(ring);
    const disc = mesh(new THREE.CircleGeometry(1.25, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, depthWrite: false }), x, 0.09, z);
    disc.rotation.x = -Math.PI / 2; scene.add(disc);
    pads.push({ x, z, ring, building: null });
  }
}
function buildVisual(kind, level) {
  const g = new THREE.Group();
  if (kind === 'barricade') {
    for (let i = -1; i <= 1; i++) {
      const post = mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.9, 7), M.wood, i * 0.85, 0.95, 0, true);
      post.rotation.z = i * 0.08; g.add(post);
      const spike = mesh(new THREE.ConeGeometry(0.2, 0.6, 7), M.stone, i * 0.85, 2.15, 0, true); g.add(spike);
    }
    const plank = mesh(new THREE.BoxGeometry(2.7, 0.42, 0.22), M.wood, 0, 1.15, 0.12, true); plank.rotation.z = 0.06; g.add(plank);
    const plank2 = mesh(new THREE.BoxGeometry(2.7, 0.36, 0.22), M.wood, 0, 0.55, -0.1, true); plank2.rotation.z = -0.05; g.add(plank2);
    if (level >= 2) g.add(mesh(new THREE.BoxGeometry(2.8, 0.3, 0.5), M.stone, 0, 0.2, 0, true));
  } else { // lamp turret
    g.add(mesh(new THREE.CylinderGeometry(0.55, 0.8, 1.5, 8), M.stone, 0, 0.75, 0, true));
    g.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.5, 7), M.dark, 0, 2.1, 0, true));
    const lamp = mesh(new THREE.SphereGeometry(0.48, 12, 10), M.lampGlow, 0, 3.0, 0); g.add(lamp); g.userData.lamp = lamp;
    g.add(mesh(new THREE.ConeGeometry(0.75, 0.6, 8), M.red, 0, 3.65, 0, true));
    if (level >= 2) { const l2 = mesh(new THREE.SphereGeometry(0.3, 10, 8), M.lampGlow, 0.75, 2.5, 0); g.add(l2); }
  }
  return g;
}
function refreshPadVisual(pad) {
  if (pad.visual) {
    scene.remove(pad.visual);
    // geometries are created per build/upgrade; materials are shared (M.*) — dispose geometry only
    pad.visual.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    pad.visual = null;
  }
  if (pad.building) {
    pad.visual = buildVisual(pad.building.kind, pad.building.level);
    pad.visual.position.set(pad.x, 0, pad.z);
    pad.visual.rotation.y = Math.atan2(pad.x, pad.z);
    scene.add(pad.visual);
    pad.ring.material.opacity = 0.25;
  } else pad.ring.material.opacity = 0.75;
}

// ---------- monsters ----------
const monsters = [];
const monBodyGeo = new THREE.IcosahedronGeometry(0.85, 1);
const monEyeGeo = new THREE.SphereGeometry(0.13, 8, 8);
function spawnMonster(type, px, pz) {
  const def = MON[type];
  const a = rand(0, Math.PI * 2), r = ISLAND_R + rand(3, 7);
  const mat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.95, flatShading: true, transparent: true, opacity: 0.94, emissive: def.color, emissiveIntensity: 0.12 });
  const g = new THREE.Group();
  const body = mesh(monBodyGeo, mat, 0, 0.95, 0, true); body.scale.set(1, 1.12, 1); g.add(body);
  const eyeMat = new THREE.MeshBasicMaterial({ color: def.eye });
  const e1 = mesh(monEyeGeo, eyeMat, -0.3, 1.25, 0.72), e2 = mesh(monEyeGeo, eyeMat, 0.3, 1.25, 0.72);
  g.add(e1, e2);
  const disposables = [mat, eyeMat];
  if (type === 'brute' || type === 'boss') {
    for (const s of [-1, 1]) { const hornGeo = new THREE.ConeGeometry(0.2, 0.95, 7); disposables.push(hornGeo);
      const horn = mesh(hornGeo, M.stone, s * 0.62, 1.95, 0, true);
      horn.rotation.z = -s * 0.5; g.add(horn); }
  }
  if (type === 'boss') for (let i = -2; i <= 2; i++) { const crownGeo = new THREE.ConeGeometry(0.22, 1.1, 6);
    disposables.push(crownGeo); g.add(mesh(crownGeo, M.lampGlow, i * 0.4, 2.25, -0.1, true)); }
  g.scale.setScalar(def.scale * 0.15);
  g.position.set(px ?? Math.cos(a) * r, 0, pz ?? Math.sin(a) * r);
  scene.add(g);
  const sc = monsterScaling(S.night, type);
  const m = { type, def, group: g, body, mat, hp: def.hp * sc.hpMul, maxHp: def.hp * sc.hpMul,
    dmg: def.dmg * sc.dmgMul, speed: def.speed * sc.speedMul, score: Math.round(def.score * sc.scoreMul),
    x: g.position.x, z: g.position.z, atkCd: 0, flash: 0, wob: rand(0, 6), dead: false, spawnT: 0.4, disposables, disposed: false };
  monsters.push(m);
  if (type === 'boss') { S.boss = m; $('bossWrap').classList.remove('hidden'); toast(t('bossRises')); }
  return m;
}

function disposeMonster(m) {
  if (!m || m.disposed) return;
  m.disposed = true;
  scene.remove(m.group);
  // body/eye geometries are shared; per-monster materials + horn/crown geometry are not
  if (m.disposables) for (const d of m.disposables) d.dispose();
}

// spawn portals: telegraph first, monster materialises after ~1s
const portals = [];
let portalSfxT = 0;
function openPortal(type) {
  const a = rand(0, Math.PI * 2), r = ISLAND_R - rand(0.5, 3.5);
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  const boss = type === 'boss';
  portals.push({ type, x, z, t: boss ? 1.5 : 1.0, total: boss ? 1.5 : 1.0, boss, fxT: 0 });
  spawnPixel('portal', x, boss ? 3.4 : 1.9, z, boss ? 8.5 : 4.6, { dur: (boss ? 1.5 : 1.0) + 0.35, opacity: 0.98 });
  spawnRing(x, z, boss ? 7 : 3.2, 0xa855f7, boss ? 1.4 : 0.95);
  if (boss) { toast(t('bossPortal'), 3.4); spawnRing(x, z, 11, 0xf472b6, 1.6); sfx.explosion(); }
  if (portalSfxT <= 0) { sfx.portal(); portalSfxT = 0.7; }
}
function updatePortals(dt) {
  portalSfxT = Math.max(0, portalSfxT - dt);
  for (let i = portals.length - 1; i >= 0; i--) {
    const p = portals[i]; p.t -= dt; p.fxT -= dt;
    const k = 1 - Math.max(0, p.t) / p.total;
    if (p.fxT <= 0) {
      p.fxT = 0.16;
      const sc = (p.boss ? 9.5 : 4.8) * (0.55 + k * 0.65);
      if (!pixelTex.portal) spawnFx(FX.portal, p.x, 1.9 * (p.boss ? 1.7 : 1), p.z, sc, 0.55, 0xd8b4fe,
        { spin: 5.5, from: 0.92, fadePow: 0.4 });
      spawnFx(FX.poof, p.x, 0.9, p.z, sc * 0.8, 0.5, 0x9d8cff, { normal: true, opacity: 0.7 });
    }
    if (p.t <= 0) {
      portals.splice(i, 1);
      spawnFx(FX.burst, p.x, 1.5, p.z, p.boss ? 8 : 3.6, 0.45, 0xc084fc);
      spawnRing(p.x, p.z, p.boss ? 8 : 3.6, 0xc084fc, 0.6);
      spawnMonster(p.type, p.x, p.z);
      refreshHUD();
    }
  }
}

// ---------- projectiles & particles (pooled) ----------
const projectiles = [];
{
  const geo = new THREE.SphereGeometry(0.2, 10, 8);
  for (let i = 0; i < 48; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const m = new THREE.Mesh(geo, mat); m.visible = false; scene.add(m);
    projectiles.push({ mesh: m, mat, active: false, x: 0, y: 0, z: 0, vx: 0, vz: 0, dmg: 0, life: 0,
      kind: 'flare', level: 0, trailT: 0 });
  }
}
// keeper weapon visual tiers: gold -> orange -> white-gold -> cyan -> violet -> white-cyan
const FLARE_TIERS = [0xffd166, 0xff9f43, 0xfff3c4, 0x67e8f9, 0xc084fc, 0xe0fbff];
function fireProjectile(x, y, z, tx, tz, speed, dmg, kind = 'flare', level = 0) {
  const p = projectiles.find(p => !p.active); if (!p) return;
  const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz) || 1;
  p.active = true; p.x = x; p.y = y; p.z = z; p.vx = dx / d * speed; p.vz = dz / d * speed;
  p.dmg = dmg; p.life = 1.6; p.kind = kind; p.level = level; p.trailT = 0;
  p.mat.color.set(kind === 'turret' ? 0xff8c42 : FLARE_TIERS[clamp(level, 0, 5)]);
  p.mesh.scale.setScalar(kind === 'turret' ? 1.15 + Math.min(level, 12) * 0.22 : 1 + Math.min(level, 12) * 0.3);
  p.mesh.visible = true; p.mesh.position.set(x, y, z);
  // muzzle flash
  if (kind === 'turret') { spawnFx(FX.fireball, x, y, z, 1.5 + level * 0.35, 0.28, 0xffb066);
    spawnPixel('fireball', x, y, z, 2.2 + level * 0.5, { dur: 0.32 }); }
  else { spawnFx(FX.flare, x, y, z, 1.6 + level * 0.55, 0.3, FLARE_TIERS[clamp(level, 0, 5)], { spin: 2.5 });
    spawnPixel('fireball', x, y, z, 2.0 + level * 0.65, { dur: 0.3, color: FLARE_TIERS[clamp(level, 0, 5)] }); }
}
const P_COUNT = 420;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(P_COUNT * 3), pVel = new Float32Array(P_COUNT * 3), pLife = new Float32Array(P_COUNT);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0xffd166, size: 0.32, transparent: true, opacity: 0.95, depthWrite: false }));
points.frustumCulled = false; scene.add(points);
let pCursor = 0;
function burst(x, y, z, n, spread = 3.2, up = 3.4) {
  for (let i = 0; i < n; i++) {
    const k = pCursor; pCursor = (pCursor + 1) % P_COUNT;
    pPos[k * 3] = x; pPos[k * 3 + 1] = y; pPos[k * 3 + 2] = z;
    pVel[k * 3] = rand(-spread, spread); pVel[k * 3 + 1] = rand(0.5, up); pVel[k * 3 + 2] = rand(-spread, spread);
    pLife[k] = rand(0.35, 0.8);
  }
}

// ---------- sprite VFX (procedural canvas + pixelfx MIT sheets, pooled) ----------
// pixelfx sheets in assets/fx/ (see LICENSE-pixelfx.txt) layer over the
// original procedural sprites: portal, fireball, hit-spark, collect-burst,
// plasma-explosion, poof, mana-burst.
function fxTexture(draw, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const radial = (g, s, stops) => {
  const gr = g.createRadialGradient(s/2, s/2, 2, s/2, s/2, s/2);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
};
const FX = {
  glow: fxTexture((g, s) => radial(g, s, [[0,'rgba(255,255,255,1)'],[0.25,'rgba(255,220,140,.85)'],[0.6,'rgba(255,160,60,.28)'],[1,'rgba(255,140,40,0)']])),
  flare: fxTexture((g, s) => { radial(g, s, [[0,'rgba(255,255,255,1)'],[0.2,'rgba(255,240,180,.95)'],[0.5,'rgba(255,180,70,.35)'],[1,'rgba(255,150,50,0)']]);
    g.strokeStyle = 'rgba(255,240,200,.95)'; g.lineWidth = 5; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4;
      g.beginPath(); g.moveTo(s/2 + Math.cos(a) * 12, s/2 + Math.sin(a) * 12);
      g.lineTo(s/2 + Math.cos(a) * (s/2 - 4), s/2 + Math.sin(a) * (s/2 - 4)); g.stroke(); } }),
  fireball: fxTexture((g, s) => { radial(g, s, [[0,'rgba(255,255,230,1)'],[0.3,'rgba(255,200,80,.95)'],[0.62,'rgba(255,110,30,.75)'],[0.85,'rgba(200,50,20,.25)'],[1,'rgba(180,40,10,0)']]);
    g.fillStyle = 'rgba(255,240,190,.9)';
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2;
      g.beginPath(); g.arc(s/2 + Math.cos(a) * 26, s/2 + Math.sin(a) * 26, 9, 0, 7); g.fill(); } }),
  portal: fxTexture((g, s) => { g.clearRect(0, 0, s, s);
    for (let ring = 0; ring < 3; ring++) {
      g.strokeStyle = ['rgba(196,141,255,.95)','rgba(139,92,246,.8)','rgba(96,200,255,.65)'][ring];
      g.lineWidth = 9 - ring * 2; g.beginPath();
      for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2;
        const r = (s/2 - 8 - ring * 13) + Math.sin(a * 5 + ring * 2) * 4;
        const x = s/2 + Math.cos(a) * r, y = s/2 + Math.sin(a) * r * 1.12;
        i === 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke(); }
    radial(g, s, [[0,'rgba(40,10,80,.55)'],[0.45,'rgba(90,40,180,.28)'],[0.75,'rgba(120,80,255,.06)'],[1,'rgba(120,80,255,0)']]); }),
  burst: fxTexture((g, s) => { radial(g, s, [[0,'rgba(255,255,255,1)'],[0.35,'rgba(255,220,150,.8)'],[1,'rgba(255,160,60,0)']]);
    g.fillStyle = 'rgba(255,245,210,.95)';
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r1 = 14, r2 = s/2 - 2;
      g.beginPath();
      g.moveTo(s/2 + Math.cos(a - 0.11) * r1, s/2 + Math.sin(a - 0.11) * r1);
      g.lineTo(s/2 + Math.cos(a) * r2, s/2 + Math.sin(a) * r2);
      g.lineTo(s/2 + Math.cos(a + 0.11) * r1, s/2 + Math.sin(a + 0.11) * r1);
      g.fill(); } }),
  spark: fxTexture((g, s) => { g.strokeStyle = 'rgba(255,250,220,1)'; g.lineWidth = 6; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3;
      g.beginPath(); g.moveTo(s/2 + Math.cos(a) * 8, s/2 + Math.sin(a) * 8);
      g.lineTo(s/2 + Math.cos(a) * (s/2 - 6), s/2 + Math.sin(a) * (s/2 - 6)); g.stroke(); }
    radial(g, s, [[0,'rgba(255,255,255,1)'],[0.3,'rgba(255,230,160,.7)'],[1,'rgba(255,200,100,0)']]); }),
  heal: fxTexture((g, s) => { radial(g, s, [[0,'rgba(220,255,230,.9)'],[0.5,'rgba(110,255,180,.35)'],[1,'rgba(80,255,170,0)']]);
    g.fillStyle = 'rgba(240,255,245,.98)';
    g.fillRect(s/2 - 7, s/2 - 30, 14, 60); g.fillRect(s/2 - 30, s/2 - 7, 60, 14);
    g.fillStyle = 'rgba(255,240,170,.95)';
    [[22,26],[102,34],[30,100],[98,96]].forEach(([x,y]) => { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }); }),
  poof: fxTexture((g, s) => { for (let i = 0; i < 9; i++) {
      const x = s/2 + Math.cos(i * 2.4) * 24, y = s/2 + Math.sin(i * 2.4) * 20;
      const gr = g.createRadialGradient(x, y, 2, x, y, 30);
      gr.addColorStop(0, 'rgba(210,200,255,.75)'); gr.addColorStop(1, 'rgba(140,120,220,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, 30, 0, 7); g.fill(); } }),
};
const FX_CAP = 110, fxPool = [];
for (let i = 0; i < FX_CAP; i++) {
  const mat = new THREE.SpriteMaterial({ map: FX.glow, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false });
  const sp = new THREE.Sprite(mat); sp.visible = false; scene.add(sp);
  fxPool.push({ sp, mat, active: false, t: 0, dur: 1, s0: 1, s1: 2, sy: 1, vy: 0, spin: 0, fadePow: 1, op: 0.95 });
}
let fxCursor = 0;
function spawnFx(tex, x, y, z, scale, dur, color = 0xffffff, opts = {}) {
  const f = fxPool[fxCursor]; fxCursor = (fxCursor + 1) % FX_CAP;
  f.active = true; f.t = 0; f.dur = dur; f.s0 = scale * (opts.from ?? 0.45); f.s1 = scale;
  f.sy = opts.sy ?? 1; f.vy = opts.vy ?? 0; f.spin = opts.spin ?? 0; f.fadePow = opts.fadePow ?? 1;
  f.mat.map = tex; f.mat.color.set(color); f.op = opts.opacity ?? 0.95; f.mat.opacity = f.op;
  f.mat.rotation = opts.rot ?? 0; f.mat.blending = opts.normal ? THREE.NormalBlending : THREE.AdditiveBlending;
  f.sp.position.set(x, y, z); f.sp.scale.set(f.s0, f.s0 * f.sy, 1); f.sp.visible = true;
  return f;
}
function updateFx(dt) {
  for (const f of fxPool) {
    if (!f.active) continue;
    f.t += dt; const k = f.t / f.dur;
    if (k >= 1) { f.active = false; f.sp.visible = false; continue; }
    const s = lerp(f.s0, f.s1, 1 - (1 - k) * (1 - k));
    f.sp.scale.set(s, s * f.sy, 1);
    f.sp.position.y += f.vy * dt;
    f.mat.rotation += f.spin * dt;
    f.mat.opacity = f.op * Math.pow(1 - k, f.fadePow) * Math.min(1, k * 6 + 0.25);
  }
}

// ---------- pixelfx sprite-sheet VFX (MIT, assets/fx/, pooled billboards) ----------
const PIXEL_DEFS = {
  portal:    { file: 'portal', frames: 24, cols: 8, fps: 10, loop: true,  aspect: 58 / 76 },
  fireball:  { file: 'fireball', frames: 18, cols: 8, fps: 15, loop: true,  aspect: 34 / 82 },
  hitSpark:  { file: 'hit-spark', frames: 16, cols: 8, fps: 30, loop: false, aspect: 48 / 82 },
  collect:   { file: 'collect-burst', frames: 22, cols: 8, fps: 15, loop: false, aspect: 65 / 67 },
  plasma:    { file: 'plasma-explosion', frames: 27, cols: 8, fps: 15, loop: false, aspect: 90 / 101 },
  poof:      { file: 'poof', frames: 25, cols: 8, fps: 15, loop: false, aspect: 55 / 67 },
  mana:      { file: 'mana-burst', frames: 19, cols: 8, fps: 10, loop: false, aspect: 75 / 104 },
};
const pixelTex = {};
{
  const loader = new THREE.TextureLoader();
  for (const [name, def] of Object.entries(PIXEL_DEFS)) {
    loader.load(`assets/fx/${def.file}.png`, tex => {
      tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true;
      pixelTex[name] = tex;
    }, undefined, () => { /* procedural fallback stays */ });
  }
}
const PIXEL_CAP = 36, pixelPool = [];
for (let i = 0; i < PIXEL_CAP; i++) {
  const mat = new THREE.SpriteMaterial({ transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false });
  const sp = new THREE.Sprite(mat); sp.visible = false; scene.add(sp);
  pixelPool.push({ sp, mat, active: false, def: null, t: 0, dur: 1, scale: 2, vy: 0, op: 0.95, frame: -1,
    texName: null, texClone: null });
}
let pixelCursor = 0;
// Cloned sheet textures are CACHED per effect and reused. The old code cloned
// on every effect switch in a pool slot and set needsUpdate=true, which
// invalidates the shared texture source and forces whole-sheet re-uploads
// again and again under night-5 trail/hit/portal spam — GPU stalls that
// froze the screen. Clones share the already-uploaded source, so they must
// NOT set needsUpdate; only their offset/repeat differ.
const pixelCloneCache = {};
function acquirePixelTexture(name, base) {
  const free = pixelCloneCache[name] || (pixelCloneCache[name] = []);
  return free.pop() || base.clone();
}
function releasePixelTexture(f) {
  if (f.texClone && f.texName) (pixelCloneCache[f.texName] || (pixelCloneCache[f.texName] = [])).push(f.texClone);
  f.texClone = null; f.texName = null; f.mat.map = null;
}
function spawnPixel(name, x, y, z, scale, opts = {}) {
  const def = PIXEL_DEFS[name], base = pixelTex[name];
  if (!def || !base) return null; // not loaded yet: procedural layer still shows
  const f = pixelPool[pixelCursor]; pixelCursor = (pixelCursor + 1) % PIXEL_CAP;
  releasePixelTexture(f);
  f.texName = name; f.texClone = acquirePixelTexture(name, base);
  f.mat.map = f.texClone;
  const rows = Math.ceil(def.frames / def.cols);
  f.mat.map.repeat.set(1 / def.cols, 1 / rows);
  f.mat.map.offset.set(0, 1 - 1 / rows);
  f.active = true; f.def = def; f.t = 0; f.frame = 0;
  f.dur = opts.dur ?? (def.frames / def.fps);
  f.scale = scale; f.vy = opts.vy ?? 0; f.op = opts.opacity ?? 0.95;
  f.mat.color.set(opts.color ?? 0xffffff);
  f.mat.blending = opts.normal ? THREE.NormalBlending : THREE.AdditiveBlending;
  f.mat.rotation = opts.rot ?? 0;
  f.sp.position.set(x, y, z);
  f.sp.scale.set(scale, scale * def.aspect, 1);
  f.sp.visible = true;
  return f;
}
function updatePixelFx(dt) {
  for (const f of pixelPool) {
    if (!f.active) continue;
    f.t += dt;
    if (f.t >= f.dur) { f.active = false; f.sp.visible = false; releasePixelTexture(f); continue; }
    const def = f.def, rows = Math.ceil(def.frames / def.cols);
    let idx = Math.floor(f.t * def.fps);
    idx = def.loop ? idx % def.frames : Math.min(idx, def.frames - 1);
    if (idx !== f.frame) {
      f.frame = idx;
      f.mat.map.offset.set((idx % def.cols) / def.cols, 1 - (Math.floor(idx / def.cols) + 1) / rows);
    }
    f.sp.position.y += f.vy * dt;
    const k = f.t / f.dur;
    f.mat.opacity = f.op * Math.min(1, k * 8 + 0.3) * (def.loop ? Math.min(1, (1 - k) * 5 + 0.15) : Math.pow(1 - k, 0.35));
  }
}

// expanding ground rings (build / upgrade / boss / dawn shockwaves)
const RING_CAP = 18, ringPool = [];
{
  const geo = new THREE.RingGeometry(0.86, 1.0, 40);
  for (let i = 0; i < RING_CAP; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = 0.14; m.visible = false;
    scene.add(m); ringPool.push({ m, mat, active: false, t: 0, dur: 1, r1: 4 });
  }
}
let ringCursor = 0;
function spawnRing(x, z, radius, color = 0xffd166, dur = 0.7) {
  const r = ringPool[ringCursor]; ringCursor = (ringCursor + 1) % RING_CAP;
  r.active = true; r.t = 0; r.dur = dur; r.r1 = radius;
  r.m.position.x = x; r.m.position.z = z; r.mat.color.set(color); r.m.visible = true;
}
function updateRings(dt) {
  for (const r of ringPool) {
    if (!r.active) continue;
    r.t += dt; const k = r.t / r.dur;
    if (k >= 1) { r.active = false; r.m.visible = false; continue; }
    const rad = Math.max(0.05, r.r1 * (1 - (1 - k) * (1 - k)));
    r.m.scale.setScalar(rad); r.mat.opacity = 0.85 * (1 - k);
  }
}
// ---------- floating drop labels at the corpse (pooled, texture-cached) ----------
// "+🪵2" style, language-neutral, colour-coded per resource. Textures are
// cached per resource+amount (a handful of combos) — never created per death.
const DROP_META = { wood: { icon: '🪵', color: '#fbbf24' },
  stone: { icon: '🪨', color: '#e2e8f0' }, oil: { icon: '🛢️', color: '#7dd3fc' } };
const dropTexCache = new Map();
function dropTexture(kind, amount) {
  const key = kind + ':' + amount;
  let tex = dropTexCache.get(key);
  if (tex) return tex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(6,22,38,.80)';
  g.strokeStyle = DROP_META[kind].color; g.lineWidth = 4;
  g.beginPath(); g.roundRect(24, 8, 208, 80, 38); g.fill(); g.stroke();
  g.font = '900 56px system-ui, "Segoe UI", "Noto Sans TC", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = DROP_META[kind].color;
  g.fillText(`+${DROP_META[kind].icon}${amount}`, 128, 50);
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter;
  dropTexCache.set(key, tex);
  return tex;
}
const DROP_CAP = 24, dropPool = [];
for (let i = 0; i < DROP_CAP; i++) {
  const mat = new THREE.SpriteMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat); sp.visible = false; sp.renderOrder = 20; scene.add(sp);
  dropPool.push({ sp, mat, active: false, t: 0, dur: 1.25, y0: 1.7 });
}
let dropCursor = 0;
function spawnDropLabel(kind, amount, x, z, delay = 0, stack = 1) {
  const f = dropPool[dropCursor]; dropCursor = (dropCursor + 1) % DROP_CAP;
  f.active = true; f.t = -delay; f.dur = 1.25;
  f.y0 = 1.55 + rand(0, 0.25) + stack * 1.05; // boss multi-drop lines stack instead of overlapping
  f.mat.map = dropTexture(kind, amount);
  f.mat.opacity = 0;
  f.sp.position.set(x + rand(-0.35, 0.35) + (stack - 1) * 1.35, f.y0, z + rand(-0.3, 0.3));
  f.sp.scale.set(3.3, 1.24, 1);
  f.sp.visible = delay <= 0;
}
function updateDropLabels(dt) {
  for (const f of dropPool) {
    if (!f.active) continue;
    f.t += dt;
    if (f.t < 0) { f.sp.visible = false; continue; }
    const k = f.t / f.dur;
    if (k >= 1) { f.active = false; f.sp.visible = false; continue; }
    f.sp.visible = true;
    f.sp.position.y = f.y0 + k * 1.9; // rise ~1.9 units over the label's life
    const s = 3.3 * (1 + k * 0.14);
    f.sp.scale.set(s, s * 0.375, 1);
    f.mat.opacity = k < 0.15 ? k / 0.15 : (k > 0.55 ? Math.max(0, 1 - (k - 0.55) / 0.45) : 1);
  }
}

// ambient fireflies at night (one Points draw, no per-frame allocation)
const FF = 70, ffGeo = new THREE.BufferGeometry(), ffPos = new Float32Array(FF * 3), ffBase = [];
for (let i = 0; i < FF; i++) {
  const a = rand(0, Math.PI * 2), r = rand(5, 23);
  ffBase.push([Math.cos(a) * r, rand(0.7, 3.4), Math.sin(a) * r, rand(0, 6)]);
}
ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
const ffMat = new THREE.PointsMaterial({ color: 0xffe9a3, size: 0.22, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const fireflies = new THREE.Points(ffGeo, ffMat); fireflies.frustumCulled = false; scene.add(fireflies);
let beamPulse = 0;

// ---------- HUD ----------
const buildBtns = [];
{
  const bar = $('buildbar');
  BUILD_DEFS.forEach((def, i) => {
    const b = document.createElement('button'); b.className = 'build'; b.type = 'button';
    b.innerHTML = `<span class="title"><span class="key">${def.key}</span><span class="icon">${def.icon}</span><span class="name"></span></span>` +
      `<span class="pips"></span><span class="cost"></span><span class="desc"></span>`;
    b._nameEl = b.querySelector('.name'); b._pipsEl = b.querySelector('.pips');
    b._costEl = b.querySelector('.cost'); b._descEl = b.querySelector('.desc');
    b._lastCost = ''; b._lastPips = null; b._lastDesc = null; b._lastName = null;
    b.addEventListener('click', () => selectBuild(i));
    bar.appendChild(b); buildBtns.push(b);
  });
}
const RES_META = { wood: { icon: '🪵', pill: 'resWood', x: 26 },
  stone: { icon: '🪨', pill: 'resStone', x: 166 },
  oil: { icon: '🛢️', pill: 'resOil', x: 306 } };
const costText = c => Object.entries(c).map(([k, v]) => `${RES_META[k].icon} ${S.res[k]}/${v}`).join('  ');
const canAfford = c => Object.entries(c).every(([k, v]) => S.res[k] >= v);
const missingText = c => Object.entries(c).filter(([k, v]) => S.res[k] < v)
  .map(([k, v]) => `${RES_META[k].icon} ${t('needMore', { n: v - S.res[k], name: resName(k) })}`).join(' · ');
function resFloater(kind, delta) {
  const el = document.createElement('div');
  el.className = 'floater ' + (delta >= 0 ? 'gain' : 'spend');
  el.textContent = `${delta >= 0 ? '+' : ''}${delta} ${RES_META[kind].icon}`;
  el.style.left = RES_META[kind].x + 'px'; el.style.top = '58px';
  $('floaters').appendChild(el);
  setTimeout(() => el.remove(), 1400);
  const pill = $(RES_META[kind].pill);
  pill.classList.remove('pulse', 'shake'); void pill.offsetWidth;
  pill.classList.add(delta >= 0 ? 'pulse' : 'shake');
}
function gainRes(kind, amount) { S.res[kind] += amount; resFloater(kind, amount); }
function pay(c) { for (const [k, v] of Object.entries(c)) { S.res[k] -= v; resFloater(k, -v); } }
let toastT = 0;
function toast(msg, dur = 2.6) { const t = $('toast'); t.textContent = msg; t.style.opacity = 1; toastT = dur; }

// ---------- endless upgrade costs & next-level stats (no level caps) ----------
const scaleCost = (base, mul) => Object.fromEntries(
  Object.entries(base).map(([k, v]) => [k, Math.max(1, Math.ceil(v * mul))]));
const lhUpgradeCost = () => scaleCost(BUILD_DEFS[2].cost, Math.pow(1.45, S.lhLevel));
const keeperUpgradeCost = () => scaleCost(BUILD_DEFS[3].cost, Math.pow(1.42, S.keeperLevel));
const padUpgradeCost = (def, level) => scaleCost(def.cost, 1.3 * Math.pow(1.55, level - 1));
function nextLightStats() {
  const L = S.lhLevel;
  return { r: Math.min(23, S.lightR + Math.max(0.25, 1.7 * Math.pow(0.82, L))),
    dps: S.lightDps + 3.5 * Math.pow(1.18, L), heal: 65 + L * 10, maxUp: 25 };
}
function nextKeeperStats() {
  const L = S.keeperLevel;
  return { dmg: S.flareDmg + Math.round(7 * Math.pow(1.16, L)),
    range: Math.min(24, S.flareRange + Math.max(0.2, 0.8 * Math.pow(0.9, L))) };
}
const splashRadius = level => level < 3 ? 0 : Math.min(5, 2.3 + (level - 3) * 0.4);
const splashFrac = level => Math.min(0.6, 0.35 + Math.max(0, level - 5) * 0.03);

function refreshHUD() {
  $('rWood').textContent = S.res.wood; $('rStone').textContent = S.res.stone; $('rOil').textContent = S.res.oil;
  $('wLevel').textContent = `Lv.${S.keeperLevel}`; $('wDmg').textContent = S.flareDmg;
  $('wRange').textContent = S.flareRange.toFixed(1);
  $('lhLevel').textContent = `Lv.${S.lhLevel}`;
  $('lhHp').textContent = `${Math.ceil(S.lhHp)} / ${S.lhMax}`;
  $('plHp').textContent = S.respawnT > 0 ? t('respawn', { s: S.respawnT.toFixed(0) }) : `${Math.ceil(S.plHp)} / ${S.plMax}`;
  $('lhFill').style.width = clamp(S.lhHp / S.lhMax * 100, 0, 100) + '%';
  $('plFill').style.width = clamp(S.plHp / S.plMax * 100, 0, 100) + '%';
  const mm = Math.floor(Math.max(0, S.timer) / 60), ss = Math.floor(Math.max(0, S.timer) % 60);
  if (S.phase === 'day') {
    $('phase').textContent = t('day', { n: S.night });
    $('timer').textContent = `${mm}:${String(ss).padStart(2, '0')}`;
    $('waveInfo').textContent = '';
    $('objective').textContent = S.buildMode ? t('objBuild')
      : (S.autoNight && S.autoCountdown !== null)
        ? t('objAuto', { s: Math.max(0, Math.ceil(S.autoCountdown)) })
        : t('objDay', { n: S.night });
  } else {
    const left = monsters.filter(m => !m.dead).length + S.spawnQueue.length + portals.length;
    $('phase').textContent = t('night', { n: S.night });
    $('timer').textContent = '';
    $('waveInfo').textContent = t('remaining', { n: left });
    $('objective').textContent = t('objNight');
  }
  $('startNightBtn').classList.toggle('hidden', S.phase !== 'day');
  BUILD_DEFS.forEach((def, i) => {
    const b = buildBtns[i];
    let cost = def.cost, pips = '', desc = L().build[def.id].desc;
    const nm = L().build[def.id].card || buildName(def); // short card title; full name elsewhere
    if (b._lastName !== nm) { b._lastName = nm; b._nameEl.textContent = nm; }
    if (def.id === 'lighthouse') {
      const nx = nextLightStats(); cost = lhUpgradeCost();
      pips = `Lv.${S.lhLevel} → Lv.${S.lhLevel + 1}`;
      desc = t('lightDesc', { a: S.lhLevel, b: S.lhLevel + 1, r1: S.lightR.toFixed(1),
        r2: nx.r.toFixed(1), d1: Math.round(S.lightDps), d2: Math.round(nx.dps), h: nx.heal });
    }
    if (def.id === 'keeper') {
      const nx = nextKeeperStats(); cost = keeperUpgradeCost();
      pips = `Lv.${S.keeperLevel} → Lv.${S.keeperLevel + 1}`;
      desc = t('flareDesc', { a: S.keeperLevel, b: S.keeperLevel + 1, d1: S.flareDmg, d2: nx.dmg,
        r1: S.flareRange.toFixed(1), r2: nx.range.toFixed(1),
        splash: S.keeperLevel + 1 >= 3 ? t('splash') : '' });
    }
    if (def.id === 'barricade' || def.id === 'lamp') {
      const built = pads.filter(p => p.building && p.building.kind === (def.id === 'lamp' ? 'lamp' : 'barricade'));
      pips = built.length ? built.map(p => `Lv.${p.building.level}`).join(' · ') : t('noneBuilt');
      desc = built.length ? L().build[def.id].descBuilt : L().build[def.id].desc;
    }
    if (b._lastPips !== pips) { b._lastPips = pips; b._pipsEl.textContent = pips; }
    if (b._lastDesc !== desc) { b._lastDesc = desc; b._descEl.textContent = desc; }
    const costHtml = Object.entries(cost).map(([k, v]) => {
      const ok = S.res[k] >= v;
      return `<span class="${ok ? 'have' : 'missing'}">${RES_META[k].icon} ${S.res[k]}/${v}${ok ? '' : ` (−${v - S.res[k]})`}</span>`;
    }).join('');
    if (b._lastCost !== costHtml) { b._lastCost = costHtml; b._costEl.innerHTML = costHtml; }
    const afford = canAfford(cost);
    b.disabled = false; // endless upgrades: no MAX state
    b.classList.toggle('affordable', afford && !b.disabled);
    b.classList.toggle('unaffordable', !afford);
    b.classList.toggle('selected', S.buildMode === def.id);
  });
  // gather / build prompt: always says exactly what E will give or cost
  const prompt = $('gatherPrompt');
  if (S.mode === 'playing' && S.respawnT <= 0) {
    const pad = S.buildMode ? pads.find(p => dist2(P.pos.x, P.pos.z, p.x, p.z) < 3.4 * 3.4) : null;
    const node = !S.gather ? nearestNode() : null;
    if (pad) {
      const def = BUILD_DEFS.find(d => d.id === S.buildMode);
      prompt.innerHTML = pad.building
        ? t('promptUpgrade', { name: buildName(BUILD_DEFS.find(d => d.id === pad.building.kind)),
            a: pad.building.level, b: pad.building.level + 1,
            cost: costText(padUpgradeCost(BUILD_DEFS.find(d => d.id === pad.building.kind), pad.building.level)) })
        : t('promptBuild', { icon: def.icon, name: buildName(def), cost: costText(def.cost) });
      prompt.classList.remove('hidden');
    } else if (node) {
      const nt = NODE_TYPES[node.type];
      prompt.innerHTML = t('promptGather', { icon: RES_META[node.type].icon, name: resName(node.type), y: nodeYield(node.type), left: node.charges, have: S.res[node.type] });
      prompt.classList.remove('hidden');
    } else prompt.classList.add('hidden');
  } else prompt.classList.add('hidden');
  if (S.boss && !S.boss.dead) {
    $('bossFill').style.width = clamp(S.boss.hp / S.boss.maxHp * 100, 0, 100) + '%';
    $('bossHp').textContent = Math.ceil(S.boss.hp);
  }
}

// ---------- building ----------
function selectBuild(i) {
  if (S.mode !== 'playing') return;
  const def = BUILD_DEFS[i];
  initAudio();
  if (def.id === 'lighthouse' || def.id === 'keeper') { applyUpgrade(def); return; }
  S.buildMode = S.buildMode === def.id ? null : def.id;
  tone(600, 0.07, 'sine', 0.08);
  refreshHUD();
}
function applyUpgrade(def) {
  const cost = def.id === 'lighthouse' ? lhUpgradeCost() : keeperUpgradeCost();
  if (!canAfford(cost)) { sfx.denied(); toast(t('notEnough', { x: missingText(cost) })); refreshHUD(); return; }
  pay(cost); sfx.build(); sfx.upgrade();
  if (def.id === 'lighthouse') {
    const nx = nextLightStats();
    S.lhLevel++; S.lightR = nx.r; S.lightDps = nx.dps; S.lhMax += nx.maxUp;
    S.lhHp = Math.min(S.lhMax, S.lhHp + nx.heal); // every light upgrade also repairs
    toast(t('lightUp', { n: S.lhLevel }));
    burst(0, 11.3, 0, 26, 2.2, 2.2);
    spawnFx(FX.heal, 0, 11.3, 0, 7, 0.9, 0xa7f3d0); spawnPixel('mana', 0, 11.3, 0, 8, { dur: 1.2 });
    spawnFx(FX.flare, 0, 11.3, 0, 9, 0.7, 0xffd166, { spin: 1.5 });
    spawnRing(0, 0, S.lightR, 0xffd166, 1.0); beamPulse = 1;
  } else {
    const nx = nextKeeperStats();
    S.keeperLevel++; S.flareDmg = nx.dmg; S.flareRange = nx.range;
    S.playerSpeed += Math.max(0.05, 0.45 * Math.pow(0.85, S.keeperLevel - 1));
    S.plMax += 10; S.plHp = Math.min(S.plMax, S.plHp + 40);
    toast(t('flareUp', { n: S.keeperLevel, d: S.flareDmg }));
    burst(P.pos.x, 1.6, P.pos.z, 18, 1.6, 2.6);
    spawnFx(FX.heal, P.pos.x, 1.8, P.pos.z, 3.4, 0.9, 0xa7f3d0, { vy: 1.2 }); spawnPixel('mana', P.pos.x, 1.9, P.pos.z, 4.2, { dur: 1.1 });
    spawnFx(FX.flare, P.pos.x, 1.8, P.pos.z, 3 + S.keeperLevel * 0.7, 0.65,
      FLARE_TIERS[clamp(S.keeperLevel, 0, 5)], { spin: 3 });
    spawnRing(P.pos.x, P.pos.z, 3.2, FLARE_TIERS[clamp(S.keeperLevel, 0, 5)], 0.7);
  }
  S.built++; refreshHUD();
}
function tryBuildAtPad(pad) {
  if (!S.buildMode) return false;
  const def = BUILD_DEFS.find(d => d.id === S.buildMode);
  if (pad.building) {
    // upgrade existing building (endless; cost/effects follow the building's own kind)
    const b = pad.building;
    const bDef = BUILD_DEFS.find(d => d.id === b.kind);
    const cost = padUpgradeCost(bDef, b.level);
    if (!canAfford(cost)) { toast(t('upgradeNeeds', { cost: costText(cost), missing: missingText(cost) })); sfx.denied(); return true; }
    pay(cost); b.level++;
    if (b.kind === 'barricade') { b.maxHp += 110 + (b.level - 2) * 35; b.hp = b.maxHp; }
    else { b.dmg += 9 + (b.level - 2) * 3;
      b.range = Math.min(22, b.range + Math.max(0.35, 1.6 * Math.pow(0.85, b.level - 2)));
      b.maxHp += 45; b.hp = b.maxHp; }
    S.built++; sfx.build(); sfx.upgrade(); burst(pad.x, 1.6, pad.z, 22);
    spawnFx(FX.heal, pad.x, 2.0, pad.z, 3.6, 0.85, 0xa7f3d0, { vy: 1 }); spawnPixel('mana', pad.x, 2.0, pad.z, 4.4, { dur: 1.1 });
    spawnRing(pad.x, pad.z, 3.4, 0x7cfc9a, 0.7);
    toast(t('upgradedTo', { icon: bDef.icon, name: buildName(bDef), n: b.level }));
    refreshPadVisual(pad); refreshHUD(); return true;
  }
  if (!canAfford(def.cost)) { toast(t('needCost', { cost: costText(def.cost), missing: missingText(def.cost) })); sfx.denied(); return true; }
  pay(def.cost);
  pad.building = def.id === 'barricade'
    ? { kind: 'barricade', level: 1, hp: 170, maxHp: 170 }
    : { kind: 'lamp', level: 1, hp: 120, maxHp: 120, dmg: 15, range: 11.5, cd: 0 };
  S.built++; sfx.build(); burst(pad.x, 1.4, pad.z, 24);
  spawnFx(FX.burst, pad.x, 1.8, pad.z, 3.8, 0.55, 0xffd166); spawnPixel('collect', pad.x, 1.9, pad.z, 3.8, { dur: 0.95 });
  spawnRing(pad.x, pad.z, 3.6, 0xffd166, 0.75);
  toast(t('builtToast', { icon: def.icon, name: buildName(def) }));
  refreshPadVisual(pad); refreshHUD(); return true;
}

// ---------- phases ----------
function startNight() {
  if (S.mode !== 'playing' || S.phase !== 'day') return;
  S.phase = 'night'; S.buildMode = null; S.gather = null; S.autoCountdown = null;
  $('gatherWrap').classList.add('hidden');
  const q = nightComposition(S.night); S.spawnQueue = [];
  for (const [type, n] of Object.entries(q)) for (let i = 0; i < n; i++) S.spawnQueue.push(type);
  // shuffle but keep boss last-ish
  S.spawnQueue.sort(() => Math.random() - 0.5);
  const bi = S.spawnQueue.indexOf('boss');
  if (bi >= 0) { S.spawnQueue.splice(bi, 1); S.spawnQueue.splice(Math.floor(S.spawnQueue.length * 0.55), 0, 'boss'); }
  S.spawnT = 0.5;
  sfx.night(); toast(S.night > 5 ? t('stronger', { n: S.night }) : t('nightComing', { n: S.night }), 3.2);
  spawnRing(0, 0, ISLAND_R * 0.9, 0x8b5cf6, 1.6); beamPulse = 1;
  refreshHUD();
}
function dawn() {
  const survived = S.night;
  S.nightsDone = survived; S.score += 500 + (survived - 1) * 100;
  sfx.dawn();
  S.night++; S.phase = 'day'; S.timer = DAY_LEN; S.dayTimerBeforeAuto = DAY_LEN;
  nodes.forEach(n => { n.charges = 2; n.group.visible = true; });
  S.plHp = Math.min(S.plMax, S.plHp + 35);
  const bonus = dawnSalvage(survived);
  for (const [k, v] of Object.entries(bonus)) gainRes(k, v);
  toast(survived === 5
    ? t('milestone5', { w: bonus.wood, s: bonus.stone, o: bonus.oil })
    : t('dawn', { n: survived, w: bonus.wood, s: bonus.stone, o: bonus.oil }), 3.6);
  if (S.autoNight) S.autoCountdown = 5; // AUTO: next night in 5 s
  spawnFx(FX.heal, 0, 11.3, 0, 10, 1.2, 0xfff3c4); spawnPixel('collect', 0, 11.3, 0, 9, { dur: 1.2 });
  spawnRing(0, 0, S.lightR + 4, 0xffd166, 1.4); beamPulse = 1;
  refreshHUD();
}
function endRun(won) {
  S.mode = 'ended'; S.autoCountdown = null;
  if (S.nightsDone > bestNights) { bestNights = S.nightsDone;
    try { localStorage.setItem('tide-light-best-nights', String(bestNights)); } catch (e) {} }
  S.score += S.kills * 0 + Math.max(0, Math.round(S.lhHp)) + S.built * 50;
  S.endWon = won; renderEndText();
  $('stScore').textContent = S.score.toLocaleString();
  $('stNights').textContent = S.nightsDone;
  $('stBest').textContent = bestNights;
  $('stKills').textContent = S.kills;
  $('stBuilt').textContent = S.built;
  $('endScreen').classList.remove('hidden');
  won ? sfx.win() : sfx.lose();
}
function resetRun() {
  monsters.forEach(disposeMonster); monsters.length = 0;
  portals.length = 0;
  fxPool.forEach(f => { f.active = false; f.sp.visible = false; });
  pixelPool.forEach(f => { f.active = false; f.sp.visible = false; releasePixelTexture(f); });
  ringPool.forEach(r => { r.active = false; r.m.visible = false; });
  dropPool.forEach(f => { f.active = false; f.sp.visible = false; });
  $('floaters').innerHTML = '';
  projectiles.forEach(p => { p.active = false; p.mesh.visible = false; });
  pads.forEach(p => { p.building = null; refreshPadVisual(p); });
  nodes.forEach(n => { n.charges = 2; n.group.visible = true; });
  Object.assign(S, { mode: 'playing', phase: 'day', night: 1, timer: DAY_LEN, elapsed: 0,
    res: { wood: 18, stone: 10, oil: 6 }, lhHp: 300, lhMax: 300, plHp: 100, plMax: 100,
    lightR: 10.5, lightDps: 5, lhLevel: 0, keeperLevel: 0,
    flareDmg: 24, flareRange: 13, playerSpeed: 7.2, kills: 0, built: 0, score: 0,
    autoCountdown: S.autoNight ? 5 : null, dayTimerBeforeAuto: DAY_LEN,
    nightsDone: 0, spawnQueue: [], boss: null, buildMode: null, gather: null, respawnT: 0 });
  P.pos.set(4.5, 0, 5.5); player.visible = true;
  $('bossWrap').classList.add('hidden');
  $('endScreen').classList.add('hidden'); $('pauseScreen').classList.add('hidden');
  $('titleScreen').classList.add('hidden'); $('hud').classList.remove('hidden');
  toast(t('day1'), 3.4);
  refreshHUD();
}

// ---------- input ----------
const keys = new Set();
const mouse = { x: 0, y: 0, down: false, wx: 8, wz: 8 };
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();
function updateMouseWorld() {
  raycaster.setFromCamera({ x: mouse.x, y: mouse.y }, camera);
  if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) { mouse.wx = hitPoint.x; mouse.wz = hitPoint.z; }
}
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  keys.add(k);
  if (S.mode === 'ended' && k === 'r') { initAudio(); resetRun(); return; }
  if (k === 'm') { toggleMute(); return; }
  if (S.mode === 'title' && (k === 'enter' || k === ' ')) { initAudio(); resetRun(); return; }
  if (k === 'p' || k === 'escape') {
    if (S.buildMode && k === 'escape') { S.buildMode = null; refreshHUD(); return; }
    togglePause(); return;
  }
  if (S.mode !== 'playing') return;
  if (k >= '1' && k <= '4') selectBuild(Number(k) - 1);
  if (k === 'n') startNight();
  if (k === 'f') toggleAutoFire();
  if (k === 'g') toggleAutoNight();
  if (k === 'e') interact();
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('mousemove', e => {
  mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = -(e.clientY / innerHeight) * 2 + 1;
});
renderer.domElement.addEventListener('mousedown', e => {
  initAudio(); updateMouseWorld();
  if (S.mode !== 'playing') return;
  if (e.button === 2) { S.buildMode = null; refreshHUD(); return; }
  if (e.button !== 0) return;
  mouse.down = true;
  if (S.buildMode) {
    const pad = pads.find(p => dist2(mouse.wx, mouse.wz, p.x, p.z) < 3.2 * 3.2);
    if (pad) { tryBuildAtPad(pad); return; }
    toast(t('clickPad')); return;
  }
  shoot();
});
addEventListener('mouseup', () => mouse.down = false);
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { zoom = clamp(zoom + Math.sign(e.deltaY) * 0.08, 0.72, 1.35); }, { passive: true });
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

function toggleMute() {
  S.muted = !S.muted;
  if (master) master.gain.value = S.muted ? 0 : 0.5;
  $('muteBtn').textContent = S.muted ? t('muted') : t('sound');
}
function togglePause() {
  if (S.mode === 'playing') { S.mode = 'paused'; $('pauseScreen').classList.remove('hidden'); }
  else if (S.mode === 'paused') { S.mode = 'playing'; $('pauseScreen').classList.add('hidden'); }
}
function nearestNode() {
  let best = null, bd = 3.0 * 3.0;
  for (const n of nodes) { if (n.charges <= 0) continue;
    const d = dist2(P.pos.x, P.pos.z, n.x, n.z); if (d < bd) { bd = d; best = n; } }
  return best;
}
function interact() {
  // build at nearby pad first if a build mode is selected
  if (S.buildMode) {
    const pad = pads.find(p => dist2(P.pos.x, P.pos.z, p.x, p.z) < 3.4 * 3.4);
    if (pad) { tryBuildAtPad(pad); return; }
  }
  const n = nearestNode();
  if (n && !S.gather) S.gather = { node: n, t: 0, need: 1.15 };
}
function refreshAutoBtns() {
  $('autoFireBtn').textContent = t(S.autoFire ? 'autoFireOn' : 'autoFireOff');
  $('autoNightBtn').textContent = t(S.autoNight ? 'autoNightOn' : 'autoNightOff');
}
function toggleAutoFire() {
  S.autoFire = !S.autoFire;
  try { localStorage.setItem('tide-light-auto-fire', S.autoFire ? '1' : '0'); } catch (e) {}
  initAudio(); tone(700, 0.08, 'sine', 0.08);
  toast(t(S.autoFire ? 'autoFireToastOn' : 'autoFireToastOff'), 2.2);
  refreshAutoBtns(); refreshHUD();
}
function toggleAutoNight() {
  S.autoNight = !S.autoNight;
  try { localStorage.setItem('tide-light-auto-night', S.autoNight ? '1' : '0'); } catch (e) {}
  initAudio(); tone(700, 0.08, 'sine', 0.08);
  if (S.autoNight) {
    if (S.mode === 'playing' && S.phase === 'day' && S.autoCountdown === null) {
      S.dayTimerBeforeAuto = S.timer; S.autoCountdown = 5; // countdown from toggle
    } // at night: dawn() arms the countdown
  } else if (S.autoCountdown !== null) {
    S.autoCountdown = null; S.timer = S.dayTimerBeforeAuto; // restore normal day timer
  }
  toast(t(S.autoNight ? 'autoNightToastOn' : 'autoNightToastOff'), 2.2);
  refreshAutoBtns(); refreshHUD();
}
function shootAt(tx, tz) {
  if (S.mode !== 'playing' || P.shootCd > 0 || S.respawnT > 0) return false;
  P.shootCd = Math.max(0.13, 0.34 - S.keeperLevel * 0.02);
  const dx = tx - P.pos.x, dz = tz - P.pos.z, dd = Math.hypot(dx, dz) || 1;
  fireProjectile(P.pos.x + dx / dd * 0.7, 1.5, P.pos.z + dz / dd * 0.7,
    tx, tz, 30 + Math.min(S.keeperLevel, 15) * 2, S.flareDmg, 'flare', S.keeperLevel);
  sfx.shoot();
  return true;
}
function shoot() { updateMouseWorld(); shootAt(mouse.wx, mouse.wz); }
// Auto-fire: nearest creature inside flare range; manual click overrides.
function autoShoot() {
  if (!S.autoFire || S.mode !== 'playing' || P.shootCd > 0 || S.respawnT > 0 || S.phase !== 'night') return;
  let best = null, bd = S.flareRange * S.flareRange;
  for (const m of monsters) { if (m.dead || m.spawnT > 0) continue;
    const d = dist2(P.pos.x, P.pos.z, m.x, m.z); if (d < bd) { bd = d; best = m; } }
  if (best && shootAt(best.x, best.z)) P.face = Math.atan2(best.x - P.pos.x, best.z - P.pos.z);
}

// ---------- combat ----------
function damageMonster(m, dmg) {
  if (m.dead) return;
  m.hp -= dmg; m.flash = 0.12;
  if (m.hp <= 0) {
    m.dead = true; S.kills++; S.score += m.score;
    burst(m.x, 1.2 * m.def.scale, m.z, m.type === 'boss' ? 70 : 20, 3.6, 4.2);
    spawnFx(FX.burst, m.x, 1.3 * m.def.scale, m.z, m.type === 'boss' ? 11 : 3.4 + m.def.scale, 0.55,
      m.type === 'boss' ? 0xf472b6 : 0xc084fc);
    spawnFx(FX.poof, m.x, 1.1 * m.def.scale, m.z, m.type === 'boss' ? 9 : 3.2, 0.85, 0xa78bfa,
      { normal: true, vy: 1.4, opacity: 0.85 });
    if (m.type === 'boss' || m.type === 'brute')
      spawnPixel('plasma', m.x, 1.6 * m.def.scale, m.z, m.type === 'boss' ? 11 : 5.5, { dur: 1.1 });
    else spawnPixel('poof', m.x, 1.2, m.z, 3.4, { dur: 0.85, normal: true, vy: 1.1, opacity: 0.92 });
    if (m.type === 'boss' || m.type === 'brute') { spawnRing(m.x, m.z, m.type === 'boss' ? 10 : 4.5, 0xf472b6, 0.9); sfx.explosion(); }
    sfx.die();
    if (m.type === 'boss') { $('bossWrap').classList.add('hidden'); toast(t('bossBanished'), 3.4); S.boss = null; }
    disposeMonster(m);
    // resource drops keep the economy moving at night; label at the corpse
    // shows exactly what was granted (boss: three lines, brute: bigger chance)
    const ds = dropScale(S.night);
    const drops = m.type === 'boss'
      ? [['wood', Math.round(6 * ds)], ['stone', Math.round(4 * ds)], ['oil', Math.round(3 * ds)]]
      : (m.type === 'brute' && Math.random() < 0.6)
        ? [[['wood', 'stone', 'oil'][Math.floor(Math.random() * 3)], Math.round(3 * ds)]]
        : (Math.random() < 0.3)
          ? [[['wood', 'stone', 'oil'][Math.floor(Math.random() * 3)], Math.round(2 * ds)]] : [];
    drops.forEach(([k, amount], i) => { gainRes(k, amount); spawnDropLabel(k, amount, m.x, m.z, i * 0.18, drops.length > 1 ? i : 1); });
    refreshHUD();
  }
}
function damageLighthouse(dmg) {
  S.lhHp -= dmg; sfx.hurt(); burst(rand(-1.5, 1.5), rand(2, 6), rand(-1.5, 1.5), 6, 1.6, 2);
  spawnFx(FX.spark, rand(-1.6, 1.6), rand(1.5, 5), rand(-1.6, 1.6), 2.4, 0.35, 0xffa07a);
  if (S.lhHp <= 0) { S.lhHp = 0; refreshHUD(); endRun(false); }
  refreshHUD();
}
function damagePlayer(dmg) {
  if (S.respawnT > 0) return;
  S.plHp -= dmg; sfx.hurt();
  spawnFx(FX.spark, P.pos.x, 1.4, P.pos.z, 2.0, 0.32, 0xff8a8a);
  if (S.plHp <= 0) {
    S.plHp = 0; S.respawnT = 3; player.visible = false; S.gather = null;
    burst(P.pos.x, 1.2, P.pos.z, 30, 3, 4); $('gatherWrap').classList.add('hidden');
    spawnFx(FX.poof, P.pos.x, 1.2, P.pos.z, 3.4, 0.9, 0xffd166, { normal: true, vy: 1.6 });
    toast(t('keeperDown'), 3);
  }
  refreshHUD();
}

// ---------- update ----------
const DAY = { bg: new THREE.Color(0x8fc7dd), fog: 0.0075, hemi: 0.95, sun: 2.0, sunC: new THREE.Color(0xfff2d0), sea: new THREE.Color(0x14607e) };
const NIGHT = { bg: new THREE.Color(0x081a30), fog: 0.021, hemi: 0.34, sun: 0.5, sunC: new THREE.Color(0x9db8e8), sea: new THREE.Color(0x0a2e44) };
const tmpColor = new THREE.Color();
let hudT = 0, fpsFrames = 0, fpsT = 0;

function update(dt, t) {
  // day/night blend always animates (title screen shows the world too)
  const target = (S.mode === 'title' || S.phase === 'day') ? 1 : 0;
  S.dayBlend += clamp(target - S.dayBlend, -dt * 0.45, dt * 0.45);
  const b = S.dayBlend;
  tmpColor.copy(NIGHT.bg).lerp(DAY.bg, b);
  scene.background.copy(tmpColor); scene.fog.color.copy(tmpColor);
  scene.fog.density = lerp(NIGHT.fog, DAY.fog, b);
  hemi.intensity = lerp(NIGHT.hemi, DAY.hemi, b);
  sun.intensity = lerp(NIGHT.sun, DAY.sun, b);
  sun.color.copy(NIGHT.sunC).lerp(DAY.sunC, b);
  M.sea.color.copy(NIGHT.sea).lerp(DAY.sea, b);
  starMat.opacity = (1 - b) * 0.95; moonMat.opacity = (1 - b) * 0.95;
  beamPulse = Math.max(0, beamPulse - dt * 0.8);
  lhLight.intensity = lerp(1250, 520, b) * (1 + beamPulse * 0.9);
  beamMat.opacity = lerp(0.20, 0.05, b) + beamPulse * 0.22;
  ffMat.opacity = (1 - b) * 0.85;
  if (ffMat.opacity > 0.02) {
    for (let i = 0; i < FF; i++) { const f = ffBase[i];
      ffPos[i * 3] = f[0] + Math.sin(t * 0.6 + f[3]) * 1.4;
      ffPos[i * 3 + 1] = f[1] + Math.sin(t * 1.1 + f[3] * 2) * 0.45;
      ffPos[i * 3 + 2] = f[2] + Math.cos(t * 0.5 + f[3]) * 1.4; }
    ffGeo.attributes.position.needsUpdate = true;
  }
  updateFx(dt); updatePixelFx(dt); updateRings(dt); updateDropLabels(dt);
  rangeRing.visible = S.autoFire && S.mode === 'playing' && S.respawnT <= 0;
  if (rangeRing.visible) { rangeRing.position.set(P.pos.x, 0.12, P.pos.z);
    rangeRing.scale.setScalar(S.flareRange);
    rangeRing.material.opacity = 0.13 + Math.sin(t * 2.6) * 0.04; }
  beams.rotation.y = t * 0.55;
  lightRing.scale.setScalar(S.lightR); lightDisc.scale.setScalar(S.lightR);
  lightRing.material.opacity = lerp(0.65, 0.35, b) + Math.sin(t * 2.4) * 0.08;
  sea.position.y = -1.15 + Math.sin(t * 0.7) * 0.08;
  foam.scale.setScalar(1 + Math.sin(t * 0.9) * 0.012);
  foam.material.opacity = 0.25 + Math.sin(t * 0.9) * 0.1;
  nodes.forEach((n, i) => { if (n.charges > 0) { n.marker.position.y = 2.1 + Math.sin(t * 2.2 + i) * 0.18; n.marker.rotation.y = t * 1.8; } });
  pads.forEach((p, i) => { if (!p.building) p.ring.material.opacity = 0.55 + Math.sin(t * 3 + i) * 0.25; });

  // camera: gentle follow, readable arena view
  const fx = S.mode === 'title' ? Math.sin(t * 0.12) * 5 : P.pos.x * 0.34;
  const fz = S.mode === 'title' ? Math.cos(t * 0.1) * 3 : P.pos.z * 0.34;
  camera.position.set(fx, 35 * zoom, fz + 25 * zoom);
  camera.lookAt(fx, 0, fz - 1.5);

  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  // particles always update
  for (let i = 0; i < P_COUNT; i++) {
    if (pLife[i] <= 0) { pPos[i * 3 + 1] = -50; continue; }
    pLife[i] -= dt;
    pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
    pVel[i * 3 + 1] -= 7.5 * dt;
  }
  pGeo.attributes.position.needsUpdate = true;

  if (S.mode !== 'playing') { player.position.copy(P.pos); return; }
  S.elapsed += dt;

  // --- player movement ---
  let mx = 0, mz = 0;
  if (keys.has('w') || keys.has('arrowup')) mz -= 1;
  if (keys.has('s') || keys.has('arrowdown')) mz += 1;
  if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
  if (keys.has('d') || keys.has('arrowright')) mx += 1;
  const moving = (mx !== 0 || mz !== 0) && S.respawnT <= 0;
  if (moving) {
    const d = Math.hypot(mx, mz); mx /= d; mz /= d;
    P.pos.x = clamp(P.pos.x + mx * S.playerSpeed * dt, -ISLAND_R + 1, ISLAND_R - 1);
    P.pos.z = clamp(P.pos.z + mz * S.playerSpeed * dt, -ISLAND_R + 1, ISLAND_R - 1);
    const rr = Math.hypot(P.pos.x, P.pos.z);
    if (rr > ISLAND_R - 0.8) { P.pos.x *= (ISLAND_R - 0.8) / rr; P.pos.z *= (ISLAND_R - 0.8) / rr; }
    if (rr < 3.4 && rr > 0.01) { P.pos.x *= 3.4 / rr; P.pos.z *= 3.4 / rr; } // don't clip into lighthouse
    P.face = Math.atan2(mx, mz); P.walkT += dt * 10;
    if (S.gather) { S.gather = null; $('gatherWrap').classList.add('hidden'); }
  }
  updateMouseWorld();
  if (!moving && S.respawnT <= 0) P.face = Math.atan2(mouse.wx - P.pos.x, mouse.wz - P.pos.z);
  player.position.set(P.pos.x, Math.abs(Math.sin(P.walkT)) * (moving ? 0.12 : 0.02), P.pos.z);
  player.rotation.y = P.face;
  playerLight.position.set(P.pos.x, 2.2, P.pos.z);
  P.shootCd = Math.max(0, P.shootCd - dt);
  if ((mouse.down && !S.buildMode) || keys.has(' ')) shoot(); else autoShoot();

  if (S.respawnT > 0) {
    S.respawnT -= dt;
    if (S.respawnT <= 0) { S.plHp = S.plMax; P.pos.set(4.5, 0, 5.5); player.visible = true; toast(t('backUp'));
      spawnFx(FX.glow, P.pos.x, 3.2, P.pos.z, 3.2, 1.0, 0xfff3c4, { sy: 2.6, from: 0.7 });
      spawnFx(FX.heal, P.pos.x, 1.8, P.pos.z, 3.6, 0.95, 0xa7f3d0, { vy: 1.2 }); spawnPixel('mana', P.pos.x, 2.2, P.pos.z, 5, { dur: 1.3 });
      spawnRing(P.pos.x, P.pos.z, 3.6, 0xffd166, 0.85); sfx.upgrade(); refreshHUD(); }
  }

  // --- gathering ---
  if (S.gather) {
    const n = S.gather.node;
    if (dist2(P.pos.x, P.pos.z, n.x, n.z) > 3.4 * 3.4 || n.charges <= 0) {
      S.gather = null; $('gatherWrap').classList.add('hidden');
    } else {
      S.gather.t += dt;
      $('gatherWrap').classList.remove('hidden');
      $('gatherLabel').textContent = t('gathering', { icon: RES_META[n.type].icon, name: resName(n.type), y: nodeYield(n.type) });
      $('gatherFill').style.width = clamp(S.gather.t / S.gather.need * 100, 0, 100) + '%';
      if (Math.random() < dt * 9) spawnFx(FX.spark, n.x + rand(-0.7, 0.7), 1.2, n.z + rand(-0.7, 0.7), 1.1, 0.4, 0xffe9a3, { vy: 1.6 });
      if (S.gather.t >= S.gather.need) {
        n.charges--; gainRes(n.type, nodeYield(n.type));
        sfx.gather(); burst(n.x, 1.4, n.z, 16, 2, 3);
        spawnFx(FX.burst, n.x, 1.6, n.z, 2.6, 0.5, 0x7cfc9a);
        spawnPixel('collect', n.x, 1.7, n.z, 3.0, { dur: 0.9 });
        spawnRing(n.x, n.z, 2.6, 0x7cfc9a, 0.6);
        toast(`+${nodeYield(n.type)} ${RES_META[n.type].icon} ${resName(n.type)}`, 1.4);
        if (n.charges <= 0) n.group.visible = false;
        S.gather = null; $('gatherWrap').classList.add('hidden'); refreshHUD();
      }
    }
  }

  // --- phase timers & spawning ---
  if (S.phase === 'day') {
    if (S.autoNight) {
      if (S.autoCountdown === null) { S.dayTimerBeforeAuto = S.timer; S.autoCountdown = 5; }
      S.autoCountdown -= dt; S.timer = Math.max(0, S.autoCountdown);
      if (S.autoCountdown <= 0) startNight();
    } else {
      S.timer -= dt;
      if (S.timer <= 0) startNight();
    }
  } else {
    if (S.spawnQueue.length) {
      S.spawnT -= dt;
      const interval = Math.max(0.32, 1.7 - S.night * 0.22);
      if (S.spawnT <= 0) {
        const alive = monsters.reduce((a, m) => a + (m.dead ? 0 : 1), 0) + portals.length;
        if (alive >= MAX_ALIVE) S.spawnT = 0.3; // concurrent cap: wait, don't drop spawns
        else { openPortal(S.spawnQueue.shift()); S.spawnT = interval * rand(0.7, 1.25); refreshHUD(); }
      }
    } else if (!portals.length && !monsters.some(m => !m.dead)) dawn();
    updatePortals(dt);
  }

  // --- lamp turrets ---
  for (const pad of pads) {
    const bld = pad.building;
    if (!bld || bld.kind !== 'lamp') continue;
    bld.cd -= dt;
    if (pad.visual && pad.visual.userData.lamp) pad.visual.userData.lamp.scale.setScalar(1 + Math.sin(t * 4 + pad.x) * 0.08);
    if (bld.cd > 0 || S.phase !== 'night') continue;
    let best = null, bd = bld.range * bld.range;
    for (const m of monsters) { if (m.dead) continue;
      const d = dist2(pad.x, pad.z, m.x, m.z); if (d < bd) { bd = d; best = m; } }
    if (best) { fireProjectile(pad.x, 3.0, pad.z, best.x, best.z, 26, bld.dmg, 'turret', bld.level);
      bld.cd = Math.max(0.34, 0.95 - (bld.level - 1) * 0.14); toneThrottled('turret', 75, 880, 0.09, 'triangle', 0.045, -300); }
  }

  // --- monsters ---
  for (const m of monsters) {
    if (m.dead) continue;
    if (m.spawnT > 0) { // materialising from portal: scale in, cannot act yet
      m.spawnT -= dt;
      const k = 1 - Math.max(0, m.spawnT) / 0.4;
      m.group.scale.setScalar(m.def.scale * (0.15 + 0.85 * k));
      m.group.position.set(m.x, Math.sin(k * Math.PI) * 0.35, m.z);
      m.group.rotation.y += dt * 7;
      continue;
    }
    const dLh = Math.hypot(m.x, m.z);
    const inLight = dLh < S.lightR;
    if (inLight && S.phase === 'night') { damageMonster(m, S.lightDps * dt);
      if (Math.random() < dt * 2.2) spawnFx(FX.spark, m.x, 1.4 * m.def.scale, m.z, 1.2, 0.35, 0xffd166, { vy: 1.2 }); }
    if (m.dead) continue;
    m.atkCd -= dt; m.flash = Math.max(0, m.flash - dt);
    m.mat.emissiveIntensity = m.flash > 0 ? 1.6 : 0.12;
    // target: blocking barricade/lamp, else nearby player, else lighthouse
    let tx = 0, tz = 0, attack = null;
    for (const pad of pads) {
      if (!pad.building) continue;
      const d = Math.hypot(m.x - pad.x, m.z - pad.z);
      if (d < 2.3 && Math.hypot(pad.x, pad.z) < dLh + 1) { tx = pad.x; tz = pad.z; attack = { kind: 'building', pad }; break; }
    }
    const dPl = Math.hypot(m.x - P.pos.x, m.z - P.pos.z);
    if (!attack && S.respawnT <= 0 && dPl < 2.6) { tx = P.pos.x; tz = P.pos.z; attack = { kind: 'player' }; }
    const dx = tx - m.x, dz = tz - m.z, dd = Math.hypot(dx, dz) || 1;
    const reach = attack ? (attack.kind === 'player' ? 1.55 : 2.0) : 3.6;
    if (dd > reach) {
      const sp = m.speed * (inLight ? 0.52 : 1);
      m.x += dx / dd * sp * dt; m.z += dz / dd * sp * dt;
    } else if (m.atkCd <= 0) {
      m.atkCd = 0.85;
      if (!attack) damageLighthouse(m.dmg);
      else if (attack.kind === 'player') damagePlayer(m.dmg);
      else {
        const bld = attack.pad.building;
        if (bld) { bld.hp -= m.dmg; sfx.hit(); burst(attack.pad.x, 1.2, attack.pad.z, 7, 1.8, 2.4);
          spawnFx(FX.spark, attack.pad.x, 1.5, attack.pad.z, 1.9, 0.32, 0xffc38a);
          if (bld.hp <= 0) { toast(t(bld.kind === 'barricade' ? 'destroyedBarricade' : 'destroyedLamp'));
            attack.pad.building = null; refreshPadVisual(attack.pad); } }
      }
      if (S.mode !== 'playing') return; // lighthouse fell mid-loop
    }
    m.wob += dt * 5;
    m.group.position.set(m.x, Math.abs(Math.sin(m.wob)) * 0.16, m.z);
    m.group.rotation.y = Math.atan2(dx, dz);
    const squash = 1 + Math.sin(m.wob) * 0.06;
    m.body.scale.set(squash, 1.12 / squash, squash);
  }
  // prune dead occasionally
  if (monsters.length > 90) { for (let i = monsters.length - 1; i >= 0; i--) if (monsters[i].dead) monsters.splice(i, 1); }

  // --- projectiles ---
  for (const p of projectiles) {
    if (!p.active) continue;
    p.life -= dt; p.x += p.vx * dt; p.z += p.vz * dt;
    p.mesh.position.set(p.x, p.y, p.z);
    p.trailT -= dt;
    if (p.trailT <= 0) { // glowing trail, pooled sprites only
      p.trailT = 0.06;
      if (p.kind === 'turret') { spawnFx(FX.fireball, p.x, p.y, p.z, 1.15 + p.level * 0.3, 0.34, 0xffa050, { from: 0.85 });
        spawnPixel('fireball', p.x, p.y, p.z, 1.9 + p.level * 0.45, { dur: 0.3, opacity: 0.9 }); }
      else { spawnFx(FX.flare, p.x, p.y, p.z, 1.25 + p.level * 0.5, 0.36,
        FLARE_TIERS[clamp(p.level, 0, 5)], { from: 0.85, spin: 4 });
        spawnPixel('fireball', p.x, p.y, p.z, 1.7 + p.level * 0.55, { dur: 0.28, opacity: 0.88,
          color: FLARE_TIERS[clamp(p.level, 0, 5)] }); }
    }
    let consumed = p.life <= 0;
    if (!consumed) for (const m of monsters) {
      if (m.dead || m.spawnT > 0) continue;
      const rr = m.def.r + 0.35 + (p.kind === 'flare' ? p.level * 0.06 : 0);
      if (dist2(p.x, p.z, m.x, m.z) < rr * rr) {
        damageMonster(m, p.dmg); sfx.hit(); burst(p.x, p.y, p.z, 8 + p.level * 3, 2, 2.6);
        spawnPixel('hitSpark', p.x, p.y, p.z, 2.6 + p.level * 0.7, { dur: 0.5 });
        if (p.kind === 'turret') spawnFx(FX.fireball, p.x, p.y, p.z, 2.2 + p.level * 0.6, 0.42, 0xffb066);
        else {
          spawnFx(FX.burst, p.x, p.y, p.z, 2.4 + p.level * 0.85, 0.45, FLARE_TIERS[clamp(p.level, 0, 5)]);
          if (p.level >= 3) { // splash from Lv.3, radius/dmg keep growing (capped)
            const sr = splashRadius(p.level);
            spawnRing(p.x, p.z, sr, FLARE_TIERS[clamp(p.level, 0, 5)], 0.45);
            for (const o of monsters) {
              if (o === m || o.dead || o.spawnT > 0) continue;
              if (dist2(p.x, p.z, o.x, o.z) < sr * sr) damageMonster(o, p.dmg * splashFrac(p.level));
            }
          }
        }
        consumed = true; break;
      }
    }
    if (consumed) { p.active = false; p.mesh.visible = false; }
  }

  hudT -= dt;
  if (hudT <= 0) { hudT = 0.25; refreshHUD(); }
}


function renderEndText() {
  if (S.endWon === undefined) return;
  $('endTitle').textContent = S.endWon ? t('winTitle') : t('loseTitle');
  $('endText').textContent = S.endWon ? t('winText')
    : t('loseText', { n: S.night, done: S.nightsDone, best: bestNights });
}
// ---------- left controls list (vertical, collapsible, remembered) ----------
let hintOpen = loadPref('tide-light-hint-open', true); // default expanded for new players
function renderHint() {
  $('hintTitle').textContent = t('hintTitle');
  $('hintChev').textContent = hintOpen ? '▾' : '▸';
  $('hintToggle').setAttribute('aria-expanded', hintOpen ? 'true' : 'false');
  const list = $('hintList');
  list.classList.toggle('hidden', !hintOpen);
  list.innerHTML = L().hintRows.map(([k, label]) =>
    `<div class="hintRow"><kbd>${k}</kbd><span>${label}</span></div>`).join('');
}
function applyLang() {
  document.title = t('docTitle');
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  $('langBtn').textContent = t('langBtn');
  $('lblWood').textContent = t('wood'); $('lblStone').textContent = t('stone'); $('lblOil').textContent = t('oil');
  $('lblFlare').textContent = t('flare'); $('lblLight').textContent = t('light');
  $('lblRange').textContent = t('range');
  $('lblLighthouse').textContent = t('lighthouse'); $('lblKeeper').textContent = t('keeper');
  $('lblBoss').textContent = t('boss');
  renderHint();
  $('startNightBtn').textContent = t('startNight');
  $('pauseBtn').textContent = t('pause');
  $('muteBtn').textContent = S.muted ? t('muted') : t('sound');
  $('gameTitle').textContent = t('title');
  $('gameSubtitle').textContent = t('subtitle');
  $('tagline').innerHTML = t('tagline');
  $('playBtn').textContent = t('play'); $('howBtn').textContent = t('how');
  $('howto').innerHTML = t('howto');
  $('pauseTitle').textContent = t('paused'); $('pauseText').textContent = t('pauseText');
  $('resumeBtn').textContent = t('resume'); $('restartBtn1').textContent = t('restartRun');
  $('againBtn').textContent = t('again');
  $('stScoreLbl').textContent = t('score'); $('stNightsLbl').textContent = t('nightsSurvived');
  $('stKillsLbl').textContent = t('banished'); $('stBuiltLbl').textContent = t('buildingsBuilt');
  $('stBestLbl').textContent = t('bestNight'); refreshAutoBtns();
  $('toast').style.opacity = 0; $('toast').textContent = ''; toastT = 0;
  if (crashed) {
    $('crashTitle').textContent = t('crashTitle');
    $('crashText').textContent = t('crashText');
    $('crashReloadBtn').textContent = t('crashReload');
  }
  renderEndText(); refreshHUD();
}

// ---------- wiring ----------
$('playBtn').addEventListener('click', () => { initAudio(); resetRun(); });
$('howBtn').addEventListener('click', () => { initAudio(); $('howto').classList.toggle('hidden'); tone(660, 0.08, 'sine', 0.08); });
$('resumeBtn').addEventListener('click', togglePause);
$('restartBtn1').addEventListener('click', () => { initAudio(); resetRun(); });
$('againBtn').addEventListener('click', () => { initAudio(); resetRun(); });
$('pauseBtn').addEventListener('click', togglePause);
$('muteBtn').addEventListener('click', () => { initAudio(); toggleMute(); });
$('startNightBtn').addEventListener('click', () => { initAudio(); startNight(); });
$('hintToggle').addEventListener('click', () => {
  hintOpen = !hintOpen;
  try { localStorage.setItem('tide-light-hint-open', hintOpen ? '1' : '0'); } catch (e) {}
  initAudio(); tone(660, 0.06, 'sine', 0.06); renderHint();
});
$('autoFireBtn').addEventListener('click', toggleAutoFire);
$('autoNightBtn').addEventListener('click', toggleAutoNight);
$('langBtn').addEventListener('click', () => {
  lang = lang === 'en' ? 'zh' : 'en';
  try { localStorage.setItem('tide-light-lang', lang); } catch (e) {}
  initAudio(); tone(700, 0.08, 'sine', 0.08); applyLang();
});

// warm materials/shaders before first play frame
renderer.compile(scene, camera);
applyLang();

// verification hook: read-only state snapshot (does not alter gameplay)
window.__TIDE__ = { state: () => ({ mode: S.mode, phase: S.phase, night: S.night, lhHp: S.lhHp, plHp: S.plHp,
  kills: S.kills, built: S.built, monsters: monsters.filter(m => !m.dead).length, queued: S.spawnQueue.length,
  portals: portals.length, keeperLevel: S.keeperLevel, flareDmg: S.flareDmg, lhLevel: S.lhLevel,
  fxActive: fxPool.filter(f => f.active).length, lang, pixelFxActive: pixelPool.filter(f => f.active).length,
  dropLabelsActive: dropPool.filter(f => f.active).length,
  autoFire: S.autoFire, autoNight: S.autoNight, autoCountdown: S.autoCountdown, hintOpen,
  flareRange: S.flareRange, lightR: S.lightR, lightDps: S.lightDps, lhMax: S.lhMax,
  nightsDone: S.nightsDone, bestNights, timer: S.timer,
  composition: nightComposition(S.night), scaling: monsterScaling(S.night, 'basic'),
  bossScaling: monsterScaling(S.night, 'boss'), salvage: dawnSalvage(S.night),
  pads: pads.map(p => p.building ? { kind: p.building.kind, level: p.building.level } : null),
  pixelClonesCached: Object.values(pixelCloneCache).reduce((a, v) => a + v.length, 0),
  activeTones, crashed, res: { ...S.res },
  player: { x: +P.pos.x.toFixed(2), z: +P.pos.z.toFixed(2) },
  nodes: nodes.map(n => ({ type: n.type, x: +n.x.toFixed(2), z: +n.z.toFixed(2), charges: n.charges })) }) };
if (new URLSearchParams(location.search).has('autostart')) resetRun();

// ---------- crash guard: never leave a silently frozen page ----------
function showCrash(err) {
  if (crashed) return;
  crashed = true;
  try {
    $('crashTitle').textContent = t('crashTitle');
    $('crashText').textContent = t('crashText');
    $('crashReloadBtn').textContent = t('crashReload');
    $('crashDetail').textContent = String((err && err.message) || err || '').slice(0, 300);
    $('crashScreen').classList.remove('hidden');
  } catch (e) { /* overlay itself must never throw */ }
}
addEventListener('error', e => showCrash(e.error || e.message));
addEventListener('unhandledrejection', e => showCrash(e.reason));
renderer.domElement.addEventListener('webglcontextlost', e => {
  e.preventDefault(); showCrash(new Error('WebGL context lost'));
});
$('crashReloadBtn').addEventListener('click', () => location.reload());

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  if (crashed) return; // overlay is up; keep the page responsive for Reload
  try {
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    update(dt, t);
    renderer.render(scene, camera);
    fpsFrames++; fpsT += rawDt;
    if (fpsT >= 0.5) { $('fps').textContent = `${Math.round(fpsFrames / fpsT)} fps`; fpsFrames = 0; fpsT = 0; }
  } catch (err) {
    // An exception here used to freeze the last frame with no explanation.
    console.error(err);
    showCrash(err);
  }
});
