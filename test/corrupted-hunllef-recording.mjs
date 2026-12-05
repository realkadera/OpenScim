// A fight with the Corrupted Hunllef written as the Outside plugin records one (Encounter Recorder's format 6), with
// the timings of the recorded fight (encounters/corrupted-hunllef/takeover.js reads them): for
// test-corrupted-hunllef-takeover.mjs. Written here because recordings are game data, never committed.
//
//   0    the player preparing, outside his room; on 10 in it (63,55), then on 55,52 from 12
//   15   his attacks every 5 ticks, four of a style: ranged 15 to 30, his switch to magic on 32; magic 35 to 50 (40
//        disables the player's prayers), to ranged on 52; ranged 55, his tornadoes 60 (out on 63, gone on 84), 65,
//        70, to magic on 72; magic 75 to 90 (85 disables), and so on to 170; his tornadoes again on 120
//   15   the player's attacks every 4 ticks, each hitting him for 25 two ticks on: the staff's six (15 to 35: his
//        prayer to magic on 35), the bow's six (39 to 59: to ranged on 59), and so on
//   19   the floor's first pattern warning (8 ticks), then each burning and the next warning back to back, their
//        lengths by his hitpoints' third (7 and 14, then 5 and 10, then 3 and 6)
//   173  he dies (9038)
export const ids = { melee: 9035, range: 9036, magic: 9037, dying: 9038, tornado: 9039 };
const origin = [1920, 5632];
const world = ([x, y]) => ({ x: x + origin[0], y: y + origin[1], p: 1 });
const lastTick = 185;
export const bossAt = [56, 57];
export const arenaMin = [50, 50];
export const meAt = (t) => (t < 10 ? [40, 55] : t < 12 ? [63, 55] : [55, 52]);
export const entered = 10;
export const died = 173;

// The player's attacks: [tick, style]; each hits him for 25 two ticks on.
export const mine = [];
for (let t = 15, n = 0; t <= 175; t += 4, n++) mine.push([t, Math.floor(n / 6) % 2 === 0 ? "magic" : "range"]);
export const hpAt = (t) => Math.max(0, 1000 - 25 * mine.filter(([at]) => at + 2 <= t).length);
// His forms: [tick, id]: the sixth attack of a style turns his prayer to it.
export const forms = [[0, ids.melee]];
for (let n = 5; n < mine.length; n += 6) forms.push([mine[n][0], mine[n][1] === "magic" ? ids.magic : ids.range]);
forms.push([died, ids.dying]);
const formAt = (t) => forms.filter(([from]) => from <= t).at(-1)[1];

// His attacks: [tick, "range" | "magic" | "disable" | "tornado"], and his switches [tick, to].
export const attacks = [];
export const switches = [];
{
  let style = "range";
  let n = 0;
  for (let t = 15; t <= 170; t += 5) {
    const kind = t === 60 || t === 120 ? "tornado" : t === 40 || t === 85 ? "disable" : style;
    attacks.push([t, kind]);
    if (++n === 4) {
      n = 0;
      style = style === "range" ? "magic" : "range";
      switches.push([t + 2, style]);
    }
  }
}
export const tornadoes = [{ summoned: 60, tiles: [[52, 52], [60, 60]] }, { summoned: 120, tiles: [[51, 51], [61, 51], [52, 60]] }];

// The floor's patterns, back to back: { warn, burn, clear, tiles } (arena-relative tiles).
const square = (size, x, y) => Array.from({ length: size * size }, (_, i) => [x + (i % size), y + Math.floor(i / size)]);
const shapes = [square(6, 0, 6), square(6, 4, 2), square(6, 2, 4), square(6, 6, 0)];
const third = (t) => (hpAt(t) / 1000 > 2 / 3 ? 0 : hpAt(t) / 1000 > 1 / 3 ? 1 : 2);
export const patterns = [];
{
  let warn = 19;
  for (let n = 0; warn < died; n++) {
    let burn = warn + 1;
    while (burn - warn < (n === 0 ? 8 : [7, 5, 3][third(burn)])) burn++;
    let clear = burn + 1;
    while (clear - burn < [14, 10, 6][third(clear)]) clear++;
    patterns.push({ warn, burn, clear, tiles: shapes[n % shapes.length] });
    warn = clear;
  }
}

export function writeHunllefFight() {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "The Corrupted Gauntlet", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const events = new Map();
  const at = (t, e, fields) => (events.get(t) ?? events.set(t, []).get(t)).push([e, fields]);
  const boss = (t) => ({ k: "npc", i: 700, id: formAt(t) });
  const bossDrawn = () => world([bossAt[0] + 2, bossAt[1] + 2]);
  at(0, "npc_spawn", { who: boss(0), ...bossDrawn(), tile: world(bossAt), o: 0, a: -1, init: false });
  forms.forEach(([t, id], n) => n > 0 && at(t, "npc_changed", { who: { k: "npc", i: 700, id }, from: forms[n - 1][1] }));
  for (const [t, kind] of attacks) {
    at(t, "anim", { who: boss(t), a: kind === "tornado" ? 8418 : 8419, o: 0 });
    if (kind === "tornado") continue;
    at(t, "proj", { id: { range: 1712, magic: 1708, disable: 1714 }[kind], to: { k: "me" }, target: world(meAt(t)), startCycle: t * 30, endCycle: (t + 2) * 30 });
    at(t + 2, "hit", { who: { k: "me" }, type: 12, amount: 0 });
    if (kind === "disable") at(t + 2, "chat", { type: "GAMEMESSAGE", text: "Your prayers have been disabled!" });
  }
  for (const [t, to] of switches) at(t, "anim", { who: boss(t), a: to === "magic" ? 8754 : 8755, o: 0 });
  for (const [t, style] of mine) {
    at(t, "anim", { who: { k: "me" }, a: style === "magic" ? 1167 : 426 });
    at(t, "proj", { id: style === "magic" ? 1723 : 249, to: boss(t), target: bossDrawn(), startCycle: t * 30, endCycle: (t + 2) * 30 });
    if (t + 2 <= died) at(t + 2, "hit", { who: boss(t + 2), type: 16, amount: 25 });
  }
  at(died, "death", { who: boss(died) });
  // His tornadoes: out 3 ticks after his summoning, gone 21 after they came; each walks at the player.
  let index = 800;
  const walking = new Map();
  for (const { summoned, tiles } of tornadoes) {
    for (const tile of tiles) {
      const who = { k: "npc", i: index++, id: ids.tornado };
      at(summoned + 3, "npc_spawn", { who, ...world(tile), tile: world(tile), o: 0, a: -1 });
      at(summoned + 24, "npc_gone", { who, ...world(tile) });
      walking.set(who.i, { who, tile: [...tile], from: summoned + 3, to: summoned + 24 });
    }
  }
  for (const { warn, burn, clear, tiles } of patterns) {
    for (const [x, y] of tiles) {
      const tile = [arenaMin[0] + x, arenaMin[1] + y];
      at(warn, "obj", { id: 36047, ...world(tile), kind: "ground" });
      at(burn, "obj_gone", { id: 36047, ...world(tile) });
      at(burn, "obj", { id: 36048, ...world(tile), kind: "ground" });
      at(clear, "obj_gone", { id: 36048, ...world(tile) });
    }
  }
  line(0, "scene", { baseX: 0, baseY: 0, plane: 1, instance: true, regions: [7768] });
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 77], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  // The corrupted staff (perfected) worn, the bow and paddlefish carried.
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [23898, 1]] });
  line(0, "items", { which: "inv", items: [[23857, 1], [23874, 1], [23874, 1]] });
  for (let t = 0; t <= lastTick; t++) {
    for (const [e, fields] of events.get(t) ?? []) line(t, e, fields);
    const me = meAt(t);
    const out = [...walking.values()].filter(({ from, to }) => from <= t && to > t);
    for (const tornado of out) {
      if (t > tornado.from) tornado.tile = [tornado.tile[0] + Math.sign(me[0] - tornado.tile[0]), tornado.tile[1] + Math.sign(me[1] - tornado.tile[1])];
    }
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(me), tile: world(me), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 70, prayMax: 77, run: 10000, spec: 1000, prayers: ["PROTECT_FROM_MISSILES"] },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: [
        ...(t < died + 4 ? [{ who: boss(t), ...bossDrawn(), tile: world(bossAt), o: 0, a: -1 }] : []),
        ...out.map(({ who, tile }) => ({ who, ...world(tile), tile: world(tile), o: 0, a: -1 })),
      ],
      players: [],
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}
