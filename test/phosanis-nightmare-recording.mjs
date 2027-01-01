// A fight with Phosani's Nightmare written as the Outside plugin records one (Encounter Recorder's format 6), solo,
// with the timings of the recorded kills (encounters/phosanis-nightmare/takeover.js reads them): for
// test-phosanis-nightmare-takeover.mjs. Written here because recordings are game data, never committed.
//
//   0    the player arrives; the countdown on 3, 12 and 19 (her waking, 8611); her first form (11153) on 27
//   29   ranged, 35 magic, 41 husks (they rise on 45 beside the player; killed on 48 and 52), 47 magic, 53 claws, 62
//        ranged, 68 spores (layout 0, planted on 69, armed on 73; her claws 74 to 99, ended on 104; they burst on 98
//        and the player, beside one, is drowsy to 123), 110 her surge (back on 112 at a lane's south end, across on
//        116), 121 magic; her shield fails on 125 (her weakened form on 126)
//   127  ranged, 133 melee, 139 magic, 145 magic, 151 claws, 160 ranged, 166 magic; the totems charged on 140, 150,
//        160 and 170; the blast on 173, she leaves on 174, her blast form on 176; two sleepwalkers on 178, one killed
//        on 182, the other taken in on 188; her blast on 190 (on the player 196); her second form (9418) on 199
//   200  magic, 206 her parasite (in the player on 211, weakened on 215, out on 232 and killed on 234), 212 magic,
//        218 ranged, 224 her flowers (back on 226, the north-east spared, planted on 230; her claws 238 to 258),
//        269 her curse (on 271; off on 304), 275 magic, 281 magic, 287 ranged; her shield fails on 290 (291)
//   293  magic, 299 ranged, 305 magic, 311 melee, 317 magic; the totems charged by 320; the blast on 323, her blast
//        form on 326, three sleepwalkers on 328, killed on 331, 333 and 335; her blast on 337; her third form (9417)
//        on 346
//   347  magic, 353 ranged, 359 magic, 365 ranged, 371 magic; her shield fails on 375 (376); 377 magic, 383 ranged,
//        389 magic; the totems charged by 395; the blast on 398, her blast form on 401, four sleepwalkers on 403, killed on 406 to 412; her blast on
//        414; her desperation (11154, healed 149) on 423
//   424  her claws without end (a set every 5 ticks); sleepwalkers on 425 (taken in on 437, its hit on 441) and 433
//        (killed on 440); she dies on 446
export const ids = { asleep: 9423, first: 11153, second: 9418, third: 9417, blast: 9422, desperation: 11154, dying: 9424 };
const weakened = { 11153: 11155, 9418: 9421, 9417: 9420 };
const origin = [3840, 9920];
const world = ([x, y]) => ({ x: x + origin[0], y: y + origin[1], p: 3 });
const lastTick = 452;
export const bossStart = [30, 29];
export const lane = [[26, 22], [26, 36]]; // CACHE (ids.js): the first of her surge's lanes
export const totemTiles = { sw: [23, 22], se: [39, 22], nw: [23, 38], ne: [39, 38] };
const totemIds = { sw: [9434, 9435, 9436], se: [9437, 9438, 9439], nw: [9440, 9441, 9442], ne: [9443, 9444, 9445] };
// tsps (ids.js): her first layout of spores.
export const sporeLayout = [[23, 31], [26, 28], [26, 34], [29, 25], [29, 37], [30, 29], [30, 33], [32, 22], [32, 40], [34, 29], [34, 33], [35, 25], [35, 37], [38, 28], [38, 34], [41, 31]];

// Her forms: [tick, id].
export const forms = [[0, ids.asleep], [27, ids.first], [126, weakened[ids.first]], [176, ids.blast], [199, ids.second], [291, weakened[ids.second]], [326, ids.blast], [346, ids.third], [376, weakened[ids.third]], [401, ids.blast], [423, ids.desperation], [446, ids.dying]];
const formAt = (t) => forms.filter(([from]) => from <= t).at(-1)[1];
// Her turns: tick -> animation.
export const turns = {
  29: 8596, 35: 8595, 41: 8605, 47: 8595, 53: 8598, 62: 8596, 68: 8600, 110: 8607, 121: 8595,
  127: 8596, 133: 8594, 139: 8595, 145: 8595, 151: 8598, 160: 8596, 166: 8595,
  200: 8595, 206: 8606, 212: 8595, 218: 8596, 224: 8607, 269: 8599, 275: 8595, 281: 8595, 287: 8596,
  293: 8595, 299: 8596, 305: 8595, 311: 8594, 317: 8595,
  347: 8595, 353: 8596, 359: 8595, 365: 8596, 371: 8595, 377: 8595, 383: 8596, 389: 8595,
};
const others = { 19: 8611, 74: 9102, 79: 9103, 104: 9104, 112: 8609, 116: 8597, 174: 8607, 176: 8610, 190: 8604, 226: 8609, 229: 8601, 238: 9102, 243: 9103, 263: 9104, 324: 8607, 326: 8610, 337: 8604, 399: 8607, 401: 8610, 414: 8604, 424: 9102, 429: 9103, 446: 8612 };
// Where she stands (her south-west tile): at the middle but for her surge.
export const bossAt = (t) => (t >= 112 && t < 116 ? lane[0] : t >= 116 && t < 120 ? lane[1] : bossStart);
// The player: south of her, beside her for her melee (133, 311), in the spared quadrant for her flowers.
export const meAt = (t) => ((t >= 131 && t < 136) || (t >= 309 && t < 314) ? [32, 28] : t >= 226 && t < 270 ? [37, 36] : [32, 26]);
// The hitsplats on her shield (18): 400 a phase, every 4 ticks from 3 after her form, the last on the tick it fails.
const shieldHits = (from, to) => {
  const ticks = [];
  for (let t = to; t >= from + 3; t -= 4) ticks.unshift(t);
  const each = Math.floor(400 / ticks.length);
  return Object.fromEntries(ticks.map((t, n) => [t, n === ticks.length - 1 ? 400 - each * (ticks.length - 1) : each]));
};
export const broke = [125, 290, 375];
export const charged = [{ sw: 140, se: 150, nw: 160, ne: 170 }, { sw: 300, se: 306, nw: 314, ne: 320 }, { sw: 380, se: 385, nw: 390, ne: 395 }];
export const claws = { 53: [[32, 26], [27, 24], [36, 30]], 74: [[32, 26], [25, 25]], 79: [[31, 27]], 84: [[32, 26]], 89: [[33, 27]], 94: [[30, 24]], 99: [[32, 26]], 151: [[32, 26], [24, 30]], 238: [[37, 36]], 243: [[36, 35]], 248: [[37, 36]], 253: [[38, 37]], 258: [[37, 36]] };
for (let t = 424; t < 446; t += 5) claws[t] = [[32, 26], [28, 24]];

export function writePhosaniFight() {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Nightmare of Ashihama", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const events = new Map();
  const at = (t, e, fields) => (events.get(t) ?? events.set(t, []).get(t)).push([e, fields]);
  const boss = (t) => ({ k: "npc", i: 900, id: formAt(t) });
  const message = (t, text) => at(t, "chat", { type: "GAMEMESSAGE", text });
  at(0, "npc_spawn", { who: boss(0), ...world(bossStart), tile: world(bossStart), o: 0, a: -1, init: false });
  let index = 901;
  const totems = {};
  for (const [corner, tile] of Object.entries(totemTiles)) {
    totems[corner] = index++;
    at(0, "npc_spawn", { who: { k: "npc", i: totems[corner], id: totemIds[corner][0] }, ...world(tile), tile: world(tile), o: 0, a: -1, init: false });
  }
  message(3, "The Nightmare will awaken in 10 seconds!");
  message(12, "The Nightmare will awaken in 5 seconds!");
  message(19, "@mes_hl_red@The Nightmare has awoken!");
  forms.forEach(([t, id], n) => n > 0 && at(t, "npc_changed", { who: { k: "npc", i: 900, id }, from: forms[n - 1][1] }));
  for (const [t, a] of [...Object.entries(turns), ...Object.entries(others)]) at(Number(t), "anim", { who: boss(Number(t)), a, o: 0 });
  // Her attacks at the player: the projectile 3 ticks on, the hit 4 on (her melee 2 on).
  for (const [t, a] of Object.entries(turns)) {
    const tick = Number(t);
    if (a === 8595 || a === 8596) {
      at(tick + 3, "proj", { id: a === 8595 ? 1764 : 1766, to: { k: "me" }, target: world(meAt(tick)), startCycle: (tick + 3) * 30, endCycle: (tick + 4) * 30 });
      at(tick + 4, "hit", { who: { k: "me" }, type: 12, amount: 0 });
    }
  }
  // Her shield, and the totems.
  const phaseStarts = [27, 199, 346];
  phaseStarts.forEach((from, n) => {
    for (const [t, amount] of Object.entries(shieldHits(from, broke[n]))) at(Number(t), "hit", { who: boss(Number(t)), type: 18, amount });
    for (const [corner, tick] of Object.entries(charged[n])) {
      const who = (stage) => ({ k: "npc", i: totems[corner], id: totemIds[corner][stage] });
      at(broke[n] + 1, "npc_changed", { who: who(1), from: totemIds[corner][0] });
      for (let k = 0; k < 4; k++) at(tick - 6 + 2 * k, "hit", { who: who(1), type: 22, amount: 50 });
      at(tick, "npc_changed", { who: who(2), from: totemIds[corner][1] });
      const blastAt = Math.max(...Object.values(charged[n])) + 3;
      at(blastAt, "npc_changed", { who: who(0), from: totemIds[corner][2] });
    }
    at(Math.max(...Object.values(charged[n])) + 3, "hit", { who: boss(0), type: 17, amount: 1066 });
  });
  for (const [t, tiles] of Object.entries(claws)) for (const tile of tiles) at(Number(t), "gfx", { id: 1767, z: -1240, ...world(tile) });
  // Her husks, beside the player.
  const minion = (id) => ({ k: "npc", i: index++, id });
  const husks = [minion(9466), minion(9467)];
  husks.forEach((who, n) => {
    const tile = n === 0 ? [33, 26] : [31, 26];
    at(45, "npc_spawn", { who, ...world(tile), tile: world(tile), o: 0, a: 8567 });
    at(48 + 4 * n, "hit", { who, type: 16, amount: 20 });
    at(48 + 4 * n, "death", { who });
    at(51 + 4 * n, "npc_gone", { who, dead: true, ...world(tile) });
  });
  at(48, "anim", { who: husks[0], a: 8565 });
  // Her spores.
  for (const tile of sporeLayout) {
    at(69, "obj", { id: 37738, ...world(tile), kind: "game" });
    at(73, "obj_gone", { id: 37738, ...world(tile) });
    at(73, "obj", { id: 37739, ...world(tile), kind: "game" });
    at(98, "obj_anim", { id: 37739, anim: 8632, ...world(tile) });
    at(100, "obj_gone", { id: 37739, ...world(tile) });
  }
  message(98, "@mes_hl_mag@The Nightmare's spores have infected you, making you feel drowsy!");
  message(123, "@mes_hl_gre@The Nightmare's infection has worn off.");
  // Her parasite.
  message(211, "@mes_hl_mag@The Nightmare has impregnated you with a deadly parasite!");
  message(215, "@mes_hl_gre@The parasite within you has been weakened.");
  const parasite = minion(9469);
  at(232, "npc_spawn", { who: parasite, ...world(meAt(232)), tile: world(meAt(232)), o: 0, a: 8561 });
  at(234, "hit", { who: parasite, type: 16, amount: 55 });
  at(234, "death", { who: parasite });
  at(237, "npc_gone", { who: parasite, dead: true, ...world(meAt(232)) });
  // Her flowers: the north and east lines spared.
  for (let n = 1; n <= 9; n++) {
    at(230, "obj", { id: 37743, ...world([32, 31 + n]), kind: "game" });
    at(230, "obj", { id: 37743, ...world([32 + n, 31]), kind: "game" });
    at(230, "obj", { id: 37740, ...world([32, 31 - n]), kind: "game" });
    at(230, "obj", { id: 37740, ...world([32 - n, 31]), kind: "game" });
  }
  // Her curse.
  message(271, "@mes_hl_pur@The Nightmare has cursed you, shuffling your prayers!");
  message(304, "@mes_hl_gre@You feel the effects of the Nightmare's curse wear off.");
  // The sleepwalkers of her blasts: [rise, [tile, killed or null, taken in or null]].
  const blasts = [
    [178, [[[41, 25], 182, null], [[23, 37], null, 188]]],
    [328, [[[41, 25], 331, null], [[38, 40], 333, null], [[23, 37], 335, null]]],
    [403, [[[41, 37], 406, null], [[38, 22], 408, null], [[26, 40], 410, null], [[23, 25], 412, null]]],
    [425, [[[38, 22], null, 437]]],
    [433, [[[41, 25], 440, null]]],
  ];
  for (const [rise, walkers] of blasts) {
    for (const [tile, killed, taken] of walkers) {
      const who = minion(9470);
      at(rise, "npc_spawn", { who, ...world(tile), tile: world(tile), o: 0, a: 8572 });
      if (killed !== null) {
        at(killed, "hit", { who, type: 16, amount: 10 });
        at(killed, "death", { who });
        at(killed + 3, "npc_gone", { who, dead: true, ...world(tile) });
      } else {
        at(taken, "anim", { who, a: 8571 });
        at(taken + 2, "npc_gone", { who, dead: false, ...world(tile) });
      }
    }
  }
  at(196, "hit", { who: { k: "me" }, type: 16, amount: 41 });
  at(343, "hit", { who: { k: "me" }, type: 16, amount: 5 });
  at(441, "hit", { who: { k: "me" }, type: 16, amount: 15 });
  // Her desperation: healed to 150, then hit to her death.
  at(423, "hit", { who: boss(423), type: 6, amount: 149 });
  for (const [t, amount] of [[425, 40], [430, 30], [435, 30], [440, 25], [446, 25]]) at(t, "hit", { who: boss(t), type: 16, amount });
  at(446, "death", { who: boss(446) });

  line(0, "scene", { baseX: 0, baseY: 0, plane: 3, instance: true, regions: [15515] });
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [13576, 1]] });
  line(0, "items", { which: "inv", items: [[385, 1], [10925, 1]] });
  const alive = new Map(); // NPC index -> { who, tile }
  for (let t = 0; t <= lastTick; t++) {
    for (const [e, fields] of events.get(t) ?? []) {
      line(t, e, fields);
      if (e === "npc_spawn" && fields.who.i !== 900) alive.set(fields.who.i, { who: fields.who, tile: [fields.x - origin[0], fields.y - origin[1]] });
      if (e === "npc_changed" && alive.has(fields.who.i)) alive.get(fields.who.i).who = fields.who;
      if (e === "npc_gone") alive.delete(fields.who.i);
    }
    const tile = bossAt(t);
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(meAt(t)), tile: world(meAt(t)), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: ["PROTECT_FROM_MAGIC"] },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: !(t >= 98 && t < 123) },
      npcs: [
        ...(t <= 446 ? [{ who: boss(t), ...world([tile[0] + 2, tile[1] + 2]), tile: world(tile), o: 0, a: -1 }] : []),
        ...[...alive.values()].map(({ who, tile: at }) => ({ who, ...world(at), tile: world(at), o: 0, a: -1 })),
      ],
      players: [],
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}
