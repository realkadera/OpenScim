// A kill of Vorkath written as the Outside plugin records one (Encounter Recorder's format 6), with the timings of the
// recorded kills (encounters/vorkath/takeover.js reads them): for test-vorkath-takeover.mjs. Written here because
// recordings are game data, never committed.
//
//   0    she sleeps (8059); the player south of her (32,22) and there throughout, but for the acid (below)
//   10   the poke: she rises (8058, 7950); awake on 17 (8061)
//   18   her standard attacks every 5 ticks: magic (18, landing on 20), ranged (23), dragonfire (28), venom (33), the
//        fireball (38: thrown on 39 at the player's tile, landing on 43), magic (43)
//   48   the acid: 56 pools, one under the player; on the floor on 51. The rapid fire from 52, one shot a tick at the
//        player's tile (the player stepping between 32,22 and 33,22 from 52), the 25th on 76
//   81   her standard attacks again: 81, 86, 91, 96, 101, 106
//   111  the icy breath (landing on 113: "You have been frozen!", the spawn thrown to 24,26); the spawn lands on 117;
//        the player kills it on 121 (unfrozen on 124, gone on 126); she attacks again on 126
//   126  her standard attacks: 126, 131, 136, 141
//   20   the player's hits on her, 33 every 5 ticks but while the spawn is up; the 23rd, of 24, kills her on 145
export const ids = { asleep: 8059, waking: 8058, boss: 8061, spawn: 8063 };
const origin = [35 * 64, 63 * 64];
const world = ([x, y]) => ({ x: x + origin[0], y: y + origin[1], p: 0 });
export const lastTick = 160;
export const bossStart = [29, 30];
export const rose = 10;
export const awake = 17;
export const died = 145;
export const maxHp = 750;
export const acidAt = 48;
export const iceAt = 111;
export const frozenAt = 113;
export const spawnAt = 117;
export const spawnDied = 121;
export const spawnTile = [24, 26];
export const meAt = (t) => (t >= 52 && t <= 77 && t % 2 === 1 ? [33, 22] : [32, 22]);

// Her turns: [tick, kind], kind a breath's (magic, ranged, dragonfire, venom, prayer, ice), "melee", "fireball" or
// "acid".
export const turns = [
  [18, "magic"], [23, "ranged"], [28, "dragonfire"], [33, "venom"], [38, "fireball"], [43, "magic"], [acidAt, "acid"],
  [81, "ranged"], [86, "magic"], [91, "prayer"], [96, "ranged"], [101, "magic"], [106, "dragonfire"], [iceAt, "ice"],
  [126, "magic"], [131, "ranged"], [136, "magic"], [141, "ranged"],
];
export const rapid = Array.from({ length: 25 }, (_, n) => acidAt + 4 + n);
// The acid's pools: a cell of the 7 x 7 grid each but its middle, and the player's tile.
export const pools = [];
for (let cx = 0; cx < 7; cx++) for (let cy = 0; cy < 7; cy++) if (cx !== 3 || cy !== 3) pools.push([22 + cx * 3, 23 + cy * 3]);
pools.push([32, 22]);

// The player's hits on her: [tick, amount].
export const mine = [];
for (let t = 20, left = maxHp; left > 0; t += 5) {
  if (t > iceAt && t <= 126) continue;
  mine.push([t, Math.min(33, left)]);
  left -= 33;
}
export const hpAt = (t) => maxHp - mine.filter(([at]) => at <= t).reduce((sum, [, amount]) => sum + amount, 0);

const barOf = (hp, max, width) => (hp <= 0 ? 0 : 1 + Math.floor(((width - 1) * hp) / max));
const breathIds = { ranged: 1477, magic: 1479, dragonfire: 393, venom: 1470, prayer: 1471, ice: 395 };

// `joinAt`: a recording that joins the kill under way, its first tick that one (she is awake when it starts).
export function writeVorkathFight({ joinAt = 0 } = {}) {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Vorkath", revision: 243, recorder: "outside", area: "Vorkath" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const events = new Map();
  const at = (t, e, fields) => (events.get(t) ?? events.set(t, []).get(t)).push([e, fields]);
  const form = (t) => (t < rose ? ids.asleep : t < awake ? ids.waking : ids.boss);
  const boss = (t) => ({ k: "npc", i: 700, id: form(t) });
  const drawn = world([bossStart[0] + 3, bossStart[1] + 3]);
  const head = world([32, 31]);
  at(joinAt, "npc_spawn", { who: boss(joinAt), ...drawn, tile: world(bossStart), o: 0, a: -1, init: true });
  at(rose, "npc_changed", { who: boss(rose), from: ids.asleep });
  at(rose, "anim", { who: boss(rose), a: 7950, o: 0 });
  at(awake, "anim", { who: boss(awake), a: -1, o: 0 });
  at(awake, "npc_changed", { who: boss(awake), from: ids.waking });
  for (const [t, kind] of turns) {
    at(t - 1, "anim", { who: boss(t - 1), a: 7948, o: 0 });
    if (kind === "melee") at(t, "anim", { who: boss(t), a: 7951, o: 0 });
    else if (kind === "fireball") {
      at(t, "anim", { who: boss(t), a: 7960, o: 0 });
      at(t + 1, "proj", { id: 1481, start: head, target: world(meAt(t + 1)), startCycle: (t + 1) * 30, endCycle: (t + 1) * 30 + 120 });
      at(t + 5, "gfx", { id: 1466, ...world(meAt(t + 1)) });
    } else if (kind === "acid") {
      at(t, "anim", { who: boss(t), a: 7957, o: 0 });
      for (const tile of pools) at(t, "proj", { id: 1483, start: head, target: world(tile), startCycle: t * 30 + 32, endCycle: t * 30 + 90 });
    } else {
      at(t, "anim", { who: boss(t), a: 7952, o: 0 });
      at(t, "proj", { id: breathIds[kind], to: { k: "me" }, start: head, target: world(meAt(t)), startCycle: t * 30 + 30, endCycle: t * 30 + 80 });
      if (kind !== "ice") at(t + 2, "hit", { who: { k: "me" }, type: 16, amount: 5 });
    }
    at(t + 2, "anim", { who: boss(t + 2), a: -1, o: 0 });
  }
  for (const t of rapid) {
    at(t, "proj", { id: 1482, start: head, target: world(meAt(t)), startCycle: t * 30, endCycle: t * 30 + 30 });
    at(t + 1, "gfx", { id: 131, ...world(meAt(t)) });
  }
  at(frozenAt, "chat", { type: "GAMEMESSAGE", text: "@mes_hl_red@You have been frozen!" });
  at(frozenAt, "anim", { who: boss(frozenAt), a: 7960, o: 0 });
  at(frozenAt, "proj", { id: 1484, start: head, target: world(spawnTile), startCycle: frozenAt * 30 + 32, endCycle: frozenAt * 30 + 120 });
  const spawn = { k: "npc", i: 701, id: ids.spawn };
  at(spawnAt, "npc_spawn", { who: spawn, ...world(spawnTile), tile: world(spawnTile), o: 0, a: -1 });
  at(spawnDied, "hit", { who: spawn, type: 16, amount: 38 });
  at(spawnDied, "death", { who: spawn });
  at(spawnDied + 3, "chat", { type: "GAMEMESSAGE", text: "@mes_hl_gre@You become unfrozen as you kill the spawn." });
  at(spawnDied + 5, "npc_gone", { who: spawn, dead: true });
  for (const [t, amount] of mine) at(t, "hit", { who: boss(t), type: 16, amount });
  at(died, "death", { who: boss(died) });
  at(died, "anim", { who: boss(died), a: 7949, o: 0 });
  line(0, "scene", { baseX: 0, baseY: 0, plane: 0, instance: true, regions: [9023] });
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 77], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [9185, 1]] });
  line(0, "items", { which: "inv", items: [[385, 1], [385, 1]] });
  const spawnUp = (t) => t >= spawnAt && t < spawnDied + 5;
  for (let t = joinAt; t <= lastTick; t++) {
    for (const [e, fields] of events.get(t) ?? []) if (t > joinAt || e === "npc_spawn") line(t, e, fields);
    const me = meAt(t);
    const hp = Math.max(0, hpAt(t));
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(me), tile: world(me), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 70, prayMax: 77, run: 10000, spec: 1000, prayers: ["PROTECT_FROM_MAGIC"] },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: [
        ...(t < died + 6 ? [{ who: boss(t), ...drawn, tile: world(bossStart), o: 0, a: -1, ...(t >= awake ? { hp: [barOf(hp, maxHp, 140), 140] } : {}) }] : []),
        ...(spawnUp(t) ? [{ who: spawn, ...world(spawnTile), tile: world(spawnTile), o: 0, a: -1, hp: [t < spawnDied ? 30 : 0, 30] }] : []),
      ],
      players: [],
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}
