// A kill of Duke Sucellus (post-quest) written as the Outside plugin records one (Encounter Recorder's format 6), with
// the timings of the recorded kill (encounters/duke-sucellus/takeover.js reads them): for
// test-duke-sucellus-takeover.mjs. Written here because recordings are game data, never committed.
//
//   0    the player gathering for the poison, outside his asylum (40,51); from 10 in the row before him (28,51)
//        but for 53 to 59 (31,45) and the second spits of his gas (31,51)
//   14   "Duke is waking up."; awake on 15 (12167 to 12191, his wake)
//   20   his melee every 5 ticks (the icicles at once, the slam 2 on: the player in the row is hit), five of them;
//        45 his gaze (avoided, 49); 51, 56 (his magic: the player at 31,45 from 53 to 59; it lands on 60) and 61;
//        66 his gas (one spit, at the vent 28,50: up on 68, gone on 84); 71, 76; 81 his gaze (avoided, 85); 87, 92;
//        97 his gas (two spits, 97 and 100, the player stepping to 31,51 for the second: at 31,50); 104, 109
//        (enraged from 106: every 4), 113; 117 his gaze, not avoided (it hits the player on 122); 123; 127 his gas
//        (two spits, 127 and 130 as before, gone on 143 and 144); 133, 137
//   21   the player's hits on him, 20 every 5 ticks; the 25th, of 5, kills him on 141
export const ids = { asleep: 12167, boss: 12191, dying: 12192, gas: 12198 };
const origin = [47 * 64, 100 * 64];
const world = ([x, y]) => ({ x: x + origin[0], y: y + origin[1], p: 0 });
export const lastTick = 160;
export const bossStart = [28, 52];
export const waking = 14;
export const woke = 15;
export const died = 141;
export const maxHp = 485;
export const meAt = (t) => (t < 10 ? [40, 51] : t >= 53 && t <= 59 ? [31, 45] : (t >= 99 && t <= 101) || (t >= 129 && t <= 131) ? [31, 51] : [28, 51]);

// The player's hits on him: [tick, amount].
export const mine = [];
for (let t = 21, left = maxHp; left > 0; t += 5) {
  mine.push([t, Math.min(20, left)]);
  left -= 20;
}
export const hpAt = (t) => maxHp - mine.filter(([at]) => at <= t).reduce((sum, [, amount]) => sum + amount, 0);

// His actions: [tick, "melee" | "magic" | "gaze" | "gas"], and the gas's spits [tick, vent, gone].
export const actions = [
  [20, "melee"], [25, "melee"], [30, "melee"], [35, "melee"], [40, "melee"], [45, "gaze"], [51, "melee"], [56, "magic"],
  [61, "melee"], [66, "gas"], [71, "melee"], [76, "melee"], [81, "gaze"], [87, "melee"], [92, "melee"], [97, "gas"],
  [104, "melee"], [109, "melee"], [113, "melee"], [117, "gaze"], [123, "melee"], [127, "gas"], [133, "melee"], [137, "melee"],
];
export const spits = [[66, [28, 50], 84], [97, [28, 50], 115], [100, [31, 50], 116], [127, [28, 50], 143], [130, [31, 50], 144]];
export const avoided = [49, 85];
export const gazeHit = 122;

const barOf = (hp, max, width) => (hp <= 0 ? 0 : 1 + Math.floor(((width - 1) * hp) / max));

// `barMax`: the hitpoints his health bar is drawn against (the awakened's 1,697 makes it an awakened kill's).
// `diesAsDying`: his death line on the form he dies as (12192), his change to it on the same tick, as the game wrote
// one of the kills recorded.
export function writeDukeFight({ barMax = maxHp, diesAsDying = false } = {}) {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Duke Sucellus", revision: 243, recorder: "outside", area: "Duke Sucellus" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const events = new Map();
  const at = (t, e, fields) => (events.get(t) ?? events.set(t, []).get(t)).push([e, fields]);
  const form = (t) => (t < woke ? ids.asleep : ids.boss);
  const boss = (t) => ({ k: "npc", i: 900, id: form(t) });
  const drawn = world([bossStart[0] + 3, bossStart[1] + 3]);
  at(0, "npc_spawn", { who: boss(0), ...drawn, tile: world(bossStart), o: 0, a: 10174, init: false });
  at(waking, "chat", { type: "GAMEMESSAGE", text: "Duke is waking up." });
  at(woke, "chat", { type: "GAMEMESSAGE", text: "@mes_hl_mag@Duke Sucellus awakens..." });
  at(woke, "npc_changed", { who: boss(woke), from: ids.asleep });
  at(woke, "anim", { who: boss(woke), a: 10179, o: 0 });
  const seq = { melee: 10176, magic: 10177, gaze: 10180, gas: 10178 };
  const isSquarelyBeside = ([x, y]) => y === bossStart[1] - 1 && x >= bossStart[0] && x < bossStart[0] + 7;
  for (const [t, kind] of actions) {
    at(t, "anim", { who: boss(t), a: seq[kind], o: 0 });
    if (kind === "melee") {
      at(t, "hit", { who: { k: "me" }, type: 16, amount: 4 });
      if (isSquarelyBeside(meAt(t + 1))) at(t + 2, "hit", { who: { k: "me" }, type: 16, amount: 20 });
    } else if (kind === "magic") {
      at(t, "proj", { id: 2434, to: { k: "me" }, start: world([31, 53]), target: world(meAt(t)), startCycle: t * 30 + 50, endCycle: t * 30 + 120 });
      at(t + 4, "hit", { who: { k: "me" }, type: 16, amount: 12 });
    } else if (kind === "gaze") {
      at(t, "chat", { type: "GAMEMESSAGE", text: "@mes_hl_pur@Duke Sucellus turns his gaze upon you..." });
    }
  }
  for (const t of avoided) at(t, "chat", { type: "SPAM", text: "@mes_hl_gre@You manage to avoid Duke Sucellus' gaze." });
  at(gazeHit, "hit", { who: { k: "me" }, type: 16, amount: 95 });
  let index = 950;
  for (const [t, vent, gone] of spits) {
    if (t !== actions.find(([a]) => a === t)?.[0]) at(t, "anim", { who: boss(t), a: seq.gas, o: 0 });
    at(t, "proj", { id: 2436, start: world([31, 53]), target: world(vent), startCycle: t * 30 + 20, endCycle: t * 30 + 90 });
    if (t + 2 >= died) continue;
    const who = { k: "npc", i: index++, id: ids.gas };
    at(t + 2, "npc_spawn", { who, ...world(vent), tile: world(vent), o: 0, a: -1 });
    at(t + 2, "spot", { who, spot: [{ id: 2431, h: 0, start: (t + 2) * 30, f: 0 }] });
    const end = Math.min(gone, died);
    at(end, "spot", { who, spot: [{ id: 2433, h: 0, start: end * 30, f: 0 }] });
    at(end + 4, "npc_gone", { who, ...world(vent) });
  }
  for (const [t, amount] of mine) at(t, "hit", { who: boss(t), type: 16, amount });
  if (diesAsDying) {
    at(died, "death", { who: { ...boss(died), id: ids.dying } });
    at(died, "npc_changed", { who: { ...boss(died), id: ids.dying }, from: ids.boss });
  } else at(died, "death", { who: boss(died) });
  at(died + 1, "anim", { who: boss(died + 1), a: 10181, o: 0 });
  line(0, "scene", { baseX: 0, baseY: 0, plane: 0, instance: true, regions: [12132] });
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 77], ["AGILITY", 70]])
    line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [4151, 1]] });
  line(0, "items", { which: "inv", items: [[385, 1], [385, 1]] });
  for (let t = 0; t <= lastTick; t++) {
    for (const [e, fields] of events.get(t) ?? []) line(t, e, fields);
    const me = meAt(t);
    const hp = Math.max(0, hpAt(t));
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(me), tile: world(me), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 70, prayMax: 77, run: 10000, spec: 1000, prayers: ["PROTECT_FROM_MELEE"] },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: t < died + 4 ? [{ who: boss(t), ...drawn, tile: world(bossStart), o: 0, a: -1, ...(t >= woke ? { hp: [barOf(barMax - (maxHp - hp), barMax, 160), 160] } : {}) }] : [],
      players: [],
    });
  }
  return { text: lines.map((l) => JSON.stringify(l)).join("\n") };
}
