// A run of the Doom of Mokhaiotl written as the Outside plugin records one (Encounter Recorder's format 6), with the
// game's timings (encounters/doom-of-mokhaiotl/takeover.js reads them): delves 4 and 5 in the room below, and the
// start of a delve 1 (writeDoomFirstDelve). For test-doom-of-mokhaiotl-takeover.mjs. Written here because recordings
// are game data, never committed.
//
// Delve 4 (his attacks every 5 ticks, 10 after a throw; 600 hitpoints):
//   2    "Delve level: 4"; he surfaces on 8; the player at 31,28, hitting him for 20 every 4 ticks from 12 to 44,
//        then for 15 every 4 from 68
//   14   an orb (magic), 19 an orb (ranged) and a magic larva past the player (it reaches him on 44, gone on 45: the
//        charge 1, his heal 10), 24 a rock (bursting on 31, standing on the player's tile on 34, the player pushed to
//        32,28, its three orbs landing 37 to 39), his melee charge on 26 (fired on 39, the beam on the player on 40)
//   44   the demonic shield raised (75% gone, two attacks made), up on 46: the player's demonbane hits of 100 on 48,
//        52, 56, 60 and 64 (each cutting the charge short); larvae from the north-west on 51 and 59; gone on 65,
//        and his free orb that tick
//   70   a rock (standing on 32,28 on 80; the player to 33,28), 80 and 85 orbs, 90 a rock (on 33,28 on 100; the
//        player to 34,28), 100, 105 and 110 orbs: his eleventh turn; 115 his turn for the earth, up on 116 (25 tiles)
//   121  the player destroys two earth (121, 123): the earthen shield from 123, walking a tile a tick to the first
//        (gone on 126, the rest of the earth on 125); 120, 125 and 130 orbs; the shockwaves land on 137 and 139;
//        140 a rock (on 34,28 on 150; the player to 35,28), and orbs every 5 ticks from 150; he dies on 176
//   every hit on him from 12 sprays acid east (pools a tick later on 34,37, 36,36 and 38,39)
// Delve 5 (attacks every 5, 625 hitpoints; he burrows when his shield ends):
//   189  "Delve level: 5" (the rocks cleared on 188); he surfaces on 195; the player at 31,28, hitting him for 40
//        every 4 ticks from 199 to 211, then for 26 every 4 from 250
//   201  an orb and two magic larvae (killed on 205 and 209), 206 a rock (bursting on 212, standing on 215 on the
//        player's tile, the player to 32,28), his charge on 208 (fired on 221)
//   226  the shield raised, up on 228; demonbane hits of 100 on 230 to 246; broken on 247 (12420), rocks falling;
//        burrowed on 252, the rocks standing on 253; the player to 40,30 on 250
//   255  the eye on 37,31: he zooms there on 258 and 259; 269 the eye on 37,31 again (he stays); he surfaces on 278
//   283  an orb; the earth up on 284 (25 tiles), the shockwaves on 305, 307 and 309; 288 an orb, 293 a rock
//        (bursting on 299 as the player steps onto one of its pieces, 39,29: it stands on 40,30, where they stood,
//        on 302), held through the shockwaves to 310: an orb, 315 an orb; he dies on 318
export const deepOrigin = [53 * 64, 100 * 64];
export const firstOrigin = [20 * 64, 149 * 64];
export const ids = { doom: 14707, shielded: 14708, burrowed: 14709, larva: 14710, rangedLarva: 14711, magicLarva: 14712, meleeLarva: 14713, earth: 14714, earthenShield: 14715 };
const seq = { orb: 12406, rock: 12407, charge: 12408, loop: 12409, cancel: 12410, fire: 12411, area: 12412, emerge: 12418, shieldBreak: 12420, move: 12417, despawn: 12422 };
const orbIds = { melee: 3378, magic: 3379, range: 3380 };
const bossStart = [29, 35];
export const lastTick = 335;

export const delve4 = {
  message: 2, spawn: 8, died: 176, raise: 44, shieldUp: 46, shieldGone: 65, earthTurn: 115, earthUp: 116,
  orbs: [[14, "magic"], [19, "range"], [65, "magic"], [80, "range"], [85, "magic"], [100, "range"], [105, "magic"], [110, "range"], [120, "magic"], [125, "range"], [130, "magic"], [150, "range"], [155, "magic"], [160, "range"], [165, "magic"], [170, "range"], [175, "magic"]],
  rocks: [{ t: 24, style: "range", charge: 26, fires: 39 }, { t: 70, style: "magic" }, { t: 90, style: "range" }, { t: 140, style: "magic" }],
  demonbane: [48, 52, 56, 60, 64],
  hits: [],
};
for (let t = 12; t <= delve4.raise; t += 4) delve4.hits.push([t, 20]);
for (let t = 68; t <= delve4.died; t += 4) delve4.hits.push([t, 15]);
export const delve5 = {
  message: 189, spawn: 195, died: 318, raise: 226, shieldUp: 228, shieldBreak: 247, burrowed: 252, eyes: [255, 269], surfaced: 278, earthUp: 284,
  orbs: [[201, "magic"], [283, "range"], [288, "magic"], [310, "range"], [315, "magic"]],
  rocks: [{ t: 206, style: "magic", charge: 208, fires: 221 }, { t: 293, style: "range" }],
  demonbane: [230, 234, 238, 242, 246],
  hits: [],
};
for (let t = 199; t <= 211; t += 4) delve5.hits.push([t, 40]);
for (let t = 250, left = 625 - 160; left > 0; t += 4, left -= 26) delve5.hits.push([t, Math.min(26, left)]);

// The player: where they stand, pushed aside by each rock that lands on them.
export function meAt(t) {
  if (t < 34) return [31, 28];
  if (t < 80) return [32, 28];
  if (t < 100) return [33, 28];
  if (t < 150) return [34, 28];
  if (t < 188) return [35, 28];
  if (t < 215) return [31, 28];
  if (t < 250) return [32, 28];
  if (t < 299) return [40, 30];
  return [39, 29];
}
// His corner: in the middle, but for delve 5's zoom (4 tiles a tick, diagonally to 35,29).
export function bossCornerAt(t) {
  if (t < 258 || t > delve5.died + 4) return bossStart;
  if (t === 258) return [33, 31];
  return [35, 29];
}

export function writeDoomRun() {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Doom of Mokhaiotl", revision: 243, recorder: "outside" }];
  const world = ([x, y]) => ({ x: x + deepOrigin[0], y: y + deepOrigin[1], p: 0 });
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const events = new Map();
  const at = (t, e, fields) => (events.get(t) ?? events.set(t, []).get(t)).push([e, fields]);
  const bosses = [{ i: 500, delve: delve4 }, { i: 600, delve: delve5 }];
  const bossOf = (t) => bosses.find(({ delve }) => t >= delve.spawn && t <= delve.died + 4) ?? null;
  const forms = [[delve4.spawn, ids.doom], [delve4.shieldUp, ids.shielded], [delve4.shieldGone, ids.doom],
    [delve5.spawn, ids.doom], [delve5.shieldUp, ids.shielded], [delve5.burrowed, ids.burrowed], [delve5.surfaced, ids.doom]];
  const formAt = (t) => forms.filter(([from]) => from <= t).at(-1)[1];
  const who = (t) => ({ k: "npc", i: bossOf(t).i, id: formAt(t) });
  const drawn = (t) => world(bossCornerAt(t).map((v) => v + 2));
  const anim = (t, a) => at(t, "anim", { who: who(t), a, o: 0 });

  at(delve4.message, "chat", { type: "GAMEMESSAGE", text: "@mes_hl_red@Delve level: 4" });
  at(delve5.message, "chat", { type: "GAMEMESSAGE", text: "@mes_hl_red@Delve level: 5" });
  for (const { i, delve } of bosses) {
    at(delve.spawn, "npc_spawn", { who: { k: "npc", i, id: ids.doom }, ...drawn(delve.spawn), tile: world(bossStart), o: 0, a: seq.emerge, init: false });
    anim(delve.spawn, seq.emerge);
    at(delve.died, "death", { who: who(delve.died) });
    anim(delve.died + 1, seq.despawn);
    at(delve.died + 8, "npc_gone", { who: { k: "npc", i, id: formAt(delve.died) } });
    for (const [t, style] of delve.orbs) {
      anim(t, seq.orb);
      at(t, "proj", { id: orbIds[style], to: { k: "me" }, start: drawn(t), target: world(meAt(t)), startCycle: t * 30 + 55, endCycle: t * 30 + (delve === delve4 ? 175 : 145) });
    }
    for (const [t, amount] of delve.hits) at(t, "hit", { who: who(t), type: 16, amount, mine: true });
    for (const t of delve.demonbane) {
      at(t, "hit", { who: who(t), type: 16, amount: 100, mine: true });
      anim(t, seq.cancel);
    }
    anim(delve.raise, seq.charge);
    forms.forEach(([t, id], n) => n > 0 && t !== delve4.spawn && t !== delve5.spawn && bossOf(t) && bossOf(t).delve === delve && at(t, "npc_changed", { who: { k: "npc", i, id }, from: forms[n - 1][1] }));
  }
  // Delve 4's shield gone: his free orb that tick (above, 65). Delve 5's breaks into a burrow.
  anim(delve5.shieldBreak, seq.shieldBreak);
  const falling = [[24, 40], [36, 26], [20, 30], [41, 44], [27, 45]];
  for (const tile of falling) at(delve5.shieldBreak, "gfx", { id: 2529, ...world(tile) });
  for (const tile of falling) at(delve5.burrowed + 1, "obj", { id: 57286, ...world(tile), kind: "game" });
  for (const t of delve5.eyes) at(t, "gfx", { id: 3416, ...world([37, 31]) });
  anim(258, seq.move);
  anim(259, seq.move);
  anim(delve5.surfaced, seq.emerge);

  // Rocks: thrown at the tile beside him towards the player, bursting 7 ticks on (6 from delve 5), standing 3 after
  // on the player's tile of the tick before the burst (OBS), their orbs (90, 120 and 150 cycles) leaving from the
  // pieces.
  const standing = new Set();
  for (const delve of [delve4, delve5]) {
    for (const { t, style, charge, fires } of delve.rocks) {
      anim(t, seq.rock);
      at(t, "proj", { id: style === "range" ? 3384 : 3385, start: drawn(t), target: world([31, 34]), startCycle: t * 30 + 60, endCycle: t * 30 + (delve === delve4 ? 210 : 180) });
      const burst = t + (delve === delve4 ? 7 : 6);
      const marked = meAt(burst - 1);
      const pieces = [marked, [marked[0] - 1, marked[1] - 1], [marked[0] + 2, marked[1] + 1], [marked[0] - 2, marked[1] + 2]];
      for (const tile of pieces) at(burst, "proj", { id: 3388, start: world([31, 34]), target: world(tile), startCycle: burst * 30, endCycle: burst * 30 + 66 });
      if (burst + 3 <= delve.died) {
        at(burst + 3, "obj", { id: 57286, ...world(marked), kind: "game" });
        standing.add(marked.join(","));
        [style, style === "range" ? "magic" : "range", style].forEach((orb, n) =>
          at(burst + 3, "proj", { id: orbIds[orb], to: { k: "me" }, start: world(pieces[n + 1]), target: world(meAt(burst + 3)), startCycle: (burst + 3) * 30, endCycle: (burst + 3) * 30 + 90 + 30 * n }));
      }
      if (charge) {
        anim(charge, seq.charge);
        anim(charge + 1, seq.loop);
        anim(fires, seq.fire);
        at(fires + 1, "hit", { who: { k: "me" }, type: 16, amount: delve === delve4 ? 80 : 80 });
      }
    }
  }
  for (const tile of standing) at(delve5.message - 1, "obj_gone", { id: 57286, ...world(tile.split(",").map(Number)) });
  for (const tile of falling) at(lastTick, "obj_gone", { id: 57286, ...world(tile) });

  // Acid: every hit on him outside his shield sends three blobs east, pooling a tick later.
  const acid = [[34, 37], [36, 36], [38, 39]];
  for (const [t] of [...delve4.hits, ...delve5.hits]) {
    for (const tile of acid) at(t, "proj", { id: 3445, start: drawn(t), target: world(tile), startCycle: t * 30, endCycle: t * 30 + 25 });
    if (t === 12) for (const tile of acid) at(13, "obj", { id: 57283, ...world(tile), kind: "ground" });
  }

  // Larvae: [index, id, born, tile, dies (killed) or gone (reached him), the prayer icon].
  const larvae = [
    { i: 900, id: ids.magicLarva, born: 19, tile: [31, 24], gone: 45, head: 7 },
    { i: 901, id: ids.meleeLarva, born: 51, tile: [22, 46], dead: 57, head: 6 },
    { i: 902, id: ids.rangedLarva, born: 59, tile: [23, 45], dead: 63, head: 8 },
    { i: 903, id: ids.magicLarva, born: 201, tile: [31, 23], dead: 205, head: 7 },
    { i: 904, id: ids.magicLarva, born: 201, tile: [32, 23], dead: 209, head: 7 },
  ];
  for (const larva of larvae) {
    const npc = { k: "npc", i: larva.i, id: larva.id };
    at(larva.born, "npc_spawn", { who: npc, ...world(larva.tile), tile: world(larva.tile), o: 0, a: 12456, head: [[440, larva.head]], init: false });
    if (larva.dead) {
      at(larva.dead - 1, "hit", { who: npc, type: 16, amount: 2 });
      at(larva.dead, "death", { who: npc });
      at(larva.dead + 2, "npc_gone", { who: npc });
    } else {
      at(larva.gone, "npc_gone", { who: npc });
      at(larva.gone, "hit", { who: { k: "npc", i: 500, id: ids.doom }, type: 6, amount: 10 });
      at(larva.gone, "hit", { who: { k: "me" }, type: 16, amount: 1 });
    }
  }
  // A larva crawls a tile every 2 ticks from the tick after it lands, to his middle.
  const larvaTile = (larva, t) => {
    let tile = [...larva.tile];
    const centre = bossCornerAt(t).map((v) => v + 2);
    for (let step = larva.born + 1; step <= t; step += 2) tile = [tile[0] + Math.sign(centre[0] - tile[0]), tile[1] + Math.sign(centre[1] - tile[1])];
    return tile;
  };

  // The volatile earth: 25 tiles of the pool, the two the player destroys first, and the earthen shield.
  const pool = [[21, 47], [22, 29], [22, 34], [22, 45], [23, 40], [24, 37], [25, 32], [25, 43], [25, 47], [26, 28], [27, 35], [27, 39], [28, 45], [29, 31], [29, 42], [30, 27], [31, 47], [32, 32], [32, 44], [33, 29], [35, 27], [35, 41], [36, 33], [36, 38], [36, 44]];
  const earth = [];
  let earthIndex = 1000;
  for (const delve of [delve4, delve5]) {
    for (const tile of pool) {
      const e = { i: earthIndex++, tile, born: delve.earthUp, gone: null, dead: null };
      if (delve === delve4 && tile.join() === "26,28") e.dead = 121;
      else if (delve === delve4 && tile.join() === "30,27") e.dead = 123;
      else e.gone = delve === delve4 ? 125 : 312;
      earth.push(e);
    }
  }
  for (const e of earth) {
    const npc = { k: "npc", i: e.i, id: ids.earth };
    at(e.born, "npc_spawn", { who: npc, ...world(e.tile), tile: world(e.tile), o: 0, a: 12432, init: false });
    if (e.dead) {
      at(e.dead, "death", { who: npc });
      at(e.dead + 2, "npc_gone", { who: npc });
    } else at(e.gone, "npc_gone", { who: npc });
  }
  // The earthen shield on the second destroyed (30,27), its 3x3 walking to the first (26,28) a tile a tick.
  const shieldPath = [[29, 26], [28, 26], [27, 26], [26, 27]];
  const earthen = { k: "npc", i: 1100, id: ids.earthenShield };
  at(123, "npc_spawn", { who: earthen, ...world([30, 27]), tile: world(shieldPath[0]), o: 0, a: 12436, init: false });
  at(126, "npc_gone", { who: earthen });
  // His shockwaves: charge, loop, slam, landing every 2 from 21 ticks after the earth (2 at delve 4, 3 at 5).
  for (const [up, waves] of [[delve4.earthUp, 2], [delve5.earthUp, 3]]) {
    const who5 = (t) => who(t);
    at(up + 15, "anim", { who: who5(up + 15), a: seq.area, o: 0 });
    for (let n = 0; n < waves; n++) at(up + 21 + 2 * n, "hit", { who: { k: "me" }, type: 16, amount: 30 });
  }

  line(0, "scene", { baseX: 0, baseY: 0, plane: 0, instance: true, regions: [13668] });
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [861, 1]] });
  line(0, "items", { which: "inv", items: [[385, 1], [385, 1]] });
  for (let t = 0; t <= lastTick; t++) {
    for (const [e, fields] of events.get(t) ?? []) line(t, e, fields);
    const me = meAt(t);
    const npcs = [];
    if (bossOf(t)) npcs.push({ who: who(t), ...drawn(t), tile: world(bossCornerAt(t)), o: 0, a: -1 });
    for (const larva of larvae) {
      const end = larva.dead ?? larva.gone;
      if (t >= larva.born && t < end) npcs.push({ who: { k: "npc", i: larva.i, id: larva.id }, ...world(larvaTile(larva, t)), tile: world(larvaTile(larva, t)), o: 0, a: -1, head: [[440, larva.head]] });
    }
    for (const e of earth) if (t >= e.born && t < (e.dead ?? e.gone)) npcs.push({ who: { k: "npc", i: e.i, id: ids.earth }, ...world(e.tile), tile: world(e.tile), o: 0, a: -1 });
    if (t >= 123 && t < 126) {
      const corner = shieldPath[t - 123];
      npcs.push({ who: earthen, ...world([corner[0] + 1, corner[1] + 1]), tile: world(corner), o: 0, a: -1 });
    }
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(me), tile: world(me), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 80, prayMax: 99, run: 10000, spec: 1000, prayers: ["PROTECT_FROM_MAGIC"] },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs,
      players: [],
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}

// The start of a run: delve 1's room, he surfaces as the recording starts; an orb on 6, a rock on 12, the melee
// charge on 14 cut short on 18 (the player beside him), an orb on 25 (18 + 8 - 1).
export function writeDoomFirstDelve() {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Doom of Mokhaiotl", revision: 243, recorder: "outside" }];
  const world = ([x, y]) => ({ x: x + firstOrigin[0], y: y + firstOrigin[1], p: 0 });
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const boss = { k: "npc", i: 400, id: ids.doom };
  const me = [31, 34];
  line(0, "scene", { baseX: 0, baseY: 0, plane: 0, instance: true, regions: [5269] });
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [4151, 1]] });
  line(0, "items", { which: "inv", items: [[385, 1]] });
  line(0, "npc_spawn", { who: boss, ...world([31, 37]), tile: world(bossStart), o: 0, a: seq.emerge, init: false });
  const events = { 0: [["anim", { who: boss, a: seq.emerge }]], 6: [["anim", { who: boss, a: seq.orb }], ["proj", { id: 3379, to: { k: "me" }, start: world([31, 37]), target: world(me), startCycle: 235, endCycle: 385 }]],
    12: [["anim", { who: boss, a: seq.rock }], ["proj", { id: 3384, start: world([31, 37]), target: world([31, 34]), startCycle: 420, endCycle: 570 }]],
    14: [["anim", { who: boss, a: seq.charge }]], 18: [["anim", { who: boss, a: seq.cancel }], ["hit", { who: boss, type: 16, amount: 30 }]],
    25: [["anim", { who: boss, a: seq.orb }], ["proj", { id: 3380, to: { k: "me" }, start: world([31, 37]), target: world(me), startCycle: 805, endCycle: 955 }]] };
  for (let t = 0; t <= 30; t++) {
    for (const [e, fields] of events[t] ?? []) line(t, e, fields);
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(me), tile: world(me), o: 0, a: -1, hpNow: 99, hpMax: 99, prayNow: 99, prayMax: 99, run: 10000, spec: 1000, prayers: [] },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: [{ who: boss, ...world([31, 37]), tile: world(bossStart), o: 0, a: -1 }],
      players: [],
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}
