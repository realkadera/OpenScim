// Xarpus's ids, his room's tiles and the numbers of his fight.
//
// Sources. REC is the measured specification of roe69's osrs-boss-simulator (MIT, github.com/roe69/
// osrs-boss-simulator, docs/bosses/xarpus.md at 6dd81b2, 12/04/2026): 44 recorded kills (32 normal, 3 entry,
// 9 hard; official worlds and Leagues / Grid Master recordings), each rule given there as "held on n of N", and
// the section of that page is named beside each number here ("REC 3.1"). WIKI is the OSRS wiki's Xarpus
// (oldid 15315550) and Theatre of Blood/Strategies; TABLE is client/data/monsters.js; CACHE the game cache's
// definitions as that page reads them. What none of them gives says "inferred", and what the page itself marks
// UNVERIFIED says so here too.
//
// Tiles are local to map square 49,68 (region 12612) on its plane 1, which the descriptor's floorLevel brings
// down to the ground: a local tile is the world one minus (3136, 4352).

export const mapSquare = { x: 49, y: 68 }; // CACHE, REC 1: region 12612
export const floorLevel = 1; // REC 1: the room is on plane 1

export const modes = ["normal", "hard", "entry"];

// REC 0: per mode, the form before the fight, the feeding form (phase 1), the combat form (phases 2 and 3) and
// the death form.
export const npcTypeIds = {
  normal: { static: 8338, feeding: 8339, combat: 8340, death: 8341 },
  entry: { static: 10766, feeding: 10767, combat: 10768, death: 10769 },
  hard: { static: 10770, feeding: 10771, combat: 10772, death: 10773 },
};

export const seqIds = {
  standFeeding: 8060, // CACHE: the stance of the forms before phase 2
  standCombat: 8058, // CACHE: the stance of the combat form
  flyUp: 8061, // REC 0: as phase 2 begins
  spit: 8059, // REC 0: every spit and retaliation
  deathA: 8062, // REC 5: on the killing tick
  deathB: 8063, // REC 5: the death form, a tick on
  exhumeLoop: 8065, // REC 0: the exhume's loop, from a tick after it appears
  poolLoop: 8068, // REC 0: the pool's
};

export const spotAnims = {
  orb: 1550, // REC 0: the heal orb, exhume to him
  exhumeEnd: 1549, // REC 0: as an exhume ends
  spit: 1555, // REC 0: the spit, its splatters and the retaliation
  splash: 1556, // REC 0: where a spit or a splatter lands
  poolEnd: [1551, 1552, 1553, 1554], // REC 3.6: a pool as he dies, by its rotation
  guano: 1557, // REC 3.5: under him
};

// REC 0: map objects, both of shape 22 (ground decoration).
export const locIds = { exhume: 32743, pool: 32744 };
export const locShape = 22;

// REC 0: sounds the server sends on a tile, [id, range]. The range is the simulator's (15; inferred).
export const sounds = {
  exhume: [3230, 15],
  exhumeEnd: [3995, 15],
  orb: [3231, 15],
  pool: [4005, 15],
  splashOnPool: [3944, 15],
  screech: [4007, 15],
  death: [3549, 15],
};

export const messages = {
  screechSay: "Screeeeech!", // REC 4.1
  screech: "Xarpus begins to stare intently.", // REC 4.1
  retaliate: "Xarpus is staring in your direction and retaliates with a powerful attack!", // REC 4.3, in red
  overheal: "An Exhumed healed Xarpus more than twice.", // REC (the game's message for the combat achievement)
  complete: { normal: "Wave 'Xarpus' (Normal Mode) complete!", hard: "Wave 'Xarpus' (Hard Mode) complete!", entry: "Wave 'Xarpus' (Entry Mode) complete!" },
};
export const retaliateColor = "#bf0000"; // REC 0

// --- the room (REC 1) -----------------------------------------------------------------------------------------

// The 15 x 15 floor: x 3163..3177, y 4380..4394 (every exhume and pool of the 44 kills is on it).
export const floor = { minX: 27, maxX: 41, minY: 28, maxY: 42 };
// The entrance: x 3169..3171 on the rows y 4380 and 4381. The fight starts as the player stands on the first.
export const entrance = [33, 34, 35].flatMap((x) => [[x, 28], [x, 29]]);
export const entranceRow = 28;
// The player starts on the entrance row: in the game a player walks in from the corridor south of it, behind a
// barrier the room's own floor does not reach (inferred: the simulator skips the walk).
export const playerStart = [34, 28];
// REC 3.0: where a scythe player stands as he flies up, beside his west side: (3167,4387).
export const meleeTile = [31, 35];

export const sizes = { feeding: 3, combat: 5 }; // CACHE
export const feedingTile = [33, 34]; // REC 1: (3169,4386), size 3
export const combatTile = [32, 33]; // REC 1: (3168,4385), size 5 after he flies up
// REC 1: every projectile starts here, and the quadrants split here: (3170,4387).
export const centre = [34, 35];

export const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
export const key = ([x, y]) => x + "," + y;
export const onFloor = ([x, y]) => x >= floor.minX && x <= floor.maxX && y >= floor.minY && y <= floor.maxY;
// Under his combat 5 x 5.
export const underBoss = ([x, y]) => Math.abs(x - centre[0]) <= 2 && Math.abs(y - centre[1]) <= 2;
// REC 1: exhumes and pools never land on his 5 x 5 but at its corners (0 of about 1,900).
export const offBoss = (tile) => !underBoss(tile) || (Math.abs(tile[0] - centre[0]) === 2 && Math.abs(tile[1] - centre[1]) === 2);

export function floorTiles() {
  const tiles = [];
  for (let y = floor.minY; y <= floor.maxY; y++) for (let x = floor.minX; x <= floor.maxX; x++) tiles.push([x, y]);
  return tiles;
}
// REC 2.4: Hard Mode's opening pools, the floor's outer two rings less the six tiles of the entrance: 98.
export function hardPrePools() {
  const entranceKeys = new Set(entrance.map(key));
  return floorTiles().filter(([x, y]) => Math.min(x - floor.minX, floor.maxX - x, y - floor.minY, floor.maxY - y) <= 1 && !entranceKeys.has(key([x, y])));
}
// REC 3.6: a pool's rotation is its quadrant round the centre: 0 south-east, 1 south-west, 2 north-west,
// 3 north-east (east is x >= the centre's, north y > it).
export function poolRotation([x, y]) {
  const east = x >= centre[0];
  const north = y > centre[1];
  return north ? (east ? 3 : 2) : east ? 0 : 1;
}

// --- phase 1: exhumes (REC 2) ---------------------------------------------------------------------------------
// Solo. The specification gives every party size from one to five; OpenScim's fights are for one player.

// REC 2.1: his hitpoints as phase 1 begins (the full scaled maximum, not 75%; the heals take him over it), and
// each heal orb's heal. Entry Mode's 520 and 6 are its recorded solo kill's.
export const startHp = { normal: 3752, hard: 4502, entry: 520 };
export const healPerOrb = { normal: 20, hard: 20, entry: 6 }; // Hard solo UNVERIFIED (the specification takes Normal's)
// REC 2.2: exhumes and the ticks between them, solo. Hard's 9 is the helper overlay's table (UNVERIFIED).
export const exhumes = { normal: 7, hard: 9, entry: 7 };
export const exhumeEvery = { normal: 12, hard: 4, entry: 12 };
// REC 2.2, 2.3: the first exhume `first` to `firstLast` ticks after the start (about uniform), each fires an orb a
// tick from `fireFrom` to `fireTo` ticks after it appears and ends `life` ticks after; phase 2 `p2After` ticks
// after the last exhume.
export const exhumeTiming = {
  normal: { first: 8, firstLast: 11, fireFrom: 3, fireTo: 10, life: 11, p2After: 20 },
  entry: { first: 8, firstLast: 11, fireFrom: 3, fireTo: 10, life: 11, p2After: 20 },
  hard: { first: 8, firstLast: 12, fireFrom: 3, fireTo: 8, life: 9, p2After: 16 },
};
export const maxFires = (mode) => exhumeTiming[mode].fireTo - exhumeTiming[mode].fireFrom + 1;
// REC 2.1: the boss HUD's maximum is the start plus every heal that could come; it reads his hitpoints of it.
export const hudMax = (mode) => startHp[mode] + exhumes[mode] * maxFires(mode) * healPerOrb[mode];
// REC 2.3: the orb, from the exhume to his centre: 10 cycles a tile (Chebyshev), heights 0 to 270, slope 50.
// The heal lands at the fire's tick plus floor(end / 30) plus 1.
export const orb = { perTileCycles: 10, startHeight: 0, endHeight: 270, slope: 50 };
export const orbHealTicks = (distance) => Math.floor((orb.perTileCycles * distance) / 30) + 1;
export const prePoolTicks = 3; // REC 2.4: Hard's opening spits land 3 ticks after the start (UNVERIFIED flight)

// --- phase 2: poison spits (REC 3) ----------------------------------------------------------------------------

// REC 3.0: "Start at phase 2" begins at the start hitpoints plus the median heals of the recorded solo kills (16
// orbs, of 2 kills).
export const p2StartOrbs = 16;
export const p2StartHp = (mode) => startHp[mode] + p2StartOrbs * healPerOrb[mode];
export const firstSpitTicks = 9; // REC 3.1 (44/44): the first spit 9 ticks after he flies up,
export const spitEvery = 4; // then every 4; the target is picked the tick before (241/241)
// REC 3.1 (584/584): the spit leaves at cycle 30 and lands at 30 x max(2, d - 1), d the Chebyshev distance from the
// centre to the tile; heights 400 to 0, slope 16, progress 32.
export const spit = { startCycles: 30, startHeight: 400, endHeight: 0, slope: 16, progress: 32 };
export const spitTicks = (distance) => Math.max(2, distance - 1);
// REC 3.3 (1,163/1,163): a splatter leaves the landing at cycle 15 and lands at 30 x (d + 1); heights 0, slope 45.
export const splatter = { startCycles: 15, startHeight: 0, endHeight: 0, slope: 45 };
export const splatterTicks = (distance) => Math.max(1, distance) + 1;
export const twoSplattersChance = 0.46; // REC 3.3: two splatters on 264 of 575 landings, else one; Entry solo none
// REC 3.2, 3.4, 3.5, 4.3: the damage seen (Normal). Hard's and Entry's splash and pool are UNVERIFIED (the
// specification's guesses), as is the guano's.
export const damage = {
  normal: { splash: [3, 8], pool: [3, 9], retaliate: [37, 72], guano: [0, 3] },
  hard: { splash: [3, 8], pool: [3, 9], retaliate: [28, 74], guano: [0, 3] },
  entry: { splash: [1, 4], pool: [1, 4], retaliate: [25, 40], guano: [0, 2] },
};
export const poolHitTicks = 2; // REC 3.4 (11/13): a tick ended on a pool is hit 2 ticks later
// REC 3.4: the first hit poisons. OBS, three normal-mode Outside recordings: in two 4-man raids (12/21/2026) the
// game's poison varp (102) is set to 10 by the poisoning hit and by some later acid hits (the pool hits of phase 3
// each time, 1 of 4 in phase 2), falls by one a pulse every 30 ticks, and every pulse hits 2: the engine's poison
// (a pulse hits the severity / 5 rounded up) with a severity of 10. In a trio (12/05/2026; its varp unread) the
// pulses were 3 while the acid kept hitting, then one 3 after the last hit and 2s: a severity of 11. So the
// poison is stronger in smaller teams; solo is unrecorded and takes the trio's 11 (inferred). Hard's and
// Entry's UNVERIFIED (Hard as normal, inferred).
export const poisonSeverity = { normal: 11, hard: 11, entry: 10 };

// --- phase 3: the screech and the stare (REC 4) ---------------------------------------------------------------

export const p3Share = 1 / 3; // REC 4.1 (44/44): on a pick slot at a third of his phase-2 hitpoints, not the wiki's 25%
export const firstStareTicks = 8; // REC 4.2 (9/9): the first stare 8 ticks after the screech,
export const stareEvery = 8; // then a new direction every 8, never the same twice in a row. OBS (three normal-mode
// kills: a trio 12/05/2026, two 4-man raids 12/21/2026; 33 stares): the first 8 ticks after the screech, then every
// 8, never twice the same, to any of the other three (diagonals too): random among them, as far as they show
export const quadrants = ["NW", "NE", "SW", "SE"];
// REC 4.2: the tiles he faces, his south-west tile plus or minus 20.
export const stareFace = { NW: [12, 53], NE: [52, 53], SW: [12, 13], SE: [52, 13] };
// OBS (the same three recordings, 33 stares): his facing, in 2048ths, as each stare settles: the game's own values, which
// the angle toward those tiles rounds one off for two of them (736 and 1824).
export const stareFacing = { NW: 735, NE: 1280, SW: 256, SE: 1825 };
// REC 4.2: the quadrants are 8 x 8, from the floor's corner to the centre lines inclusive: the centre's row and
// column belong to both neighbours (5 retaliations seen from them).
export function inQuadrant(quadrant, [x, y]) {
  const west = quadrant === "NW" || quadrant === "SW";
  const north = quadrant === "NW" || quadrant === "NE";
  const xIn = west ? x >= floor.minX && x <= centre[0] : x >= centre[0] && x <= floor.maxX;
  const yIn = north ? y >= centre[1] && y <= floor.maxY : y >= floor.minY && y <= centre[1];
  return xIn && yIn;
}
export function quadrantOf([x, y]) {
  const west = x < centre[0];
  const north = y > centre[1];
  return north ? (west ? "NW" : "NE") : west ? "SW" : "SE";
}
// REC 4.3: the retaliation's flight by distance: 25 cycles to 3 tiles, 30 at 4, then 30 a tile more; the hit at
// the sequence plus floor(end / 30) plus 1. Typeless.
export function retaliateCycles(distance) {
  if (distance <= 3) return 25;
  if (distance === 4) return 30;
  return 30 * (distance - 3);
}
export const retaliateHitTicks = (distance) => Math.floor(retaliateCycles(distance) / 30) + 1;

// REC 5: the death sequence on the killing tick, the death form a tick on, gone 3 ticks after that.
export const deathTicks = 4;
