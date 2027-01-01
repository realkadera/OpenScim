// The Great Olm's ids and its chamber's tiles. Tiles are local to map square
// 50,89 (region 12889), the chamber's square in the cache; a local tile is the
// world one minus (3200, 5696).
//
// OBS: the recorder's solo raid of 30 November 2026 (outside.wiki recordings
// 20261130-164746-Chambers-of-Xeric and 20261130-173746-Chambers-of-Xeric_1,
// the second the Olm's chamber: 4,402 ticks, eleven claws and the head killed).
// CACHE: the definitions the recording names, read with tools/cache-objects.mjs.

// The NPCs the player clicks. CACHE: their one model (32709) is a placeholder;
// what is drawn is the locs below, as the game draws them.
// OBS: 7553 to 7555 are the parts that fight; 7550 to 7552 the same parts as
// they rise (level 0, no options), turned into the others when they are up.
// TABLE lists 7553 to 7555 as "Challenge Mode": the recording shows them in a
// normal raid, so their stats are read from the table's normal entries.
export const npcTypeIds = {
  head: 7554, // CACHE "Great Olm", size 5
  leftClaw: 7555, // CACHE "Great Olm (Left claw)"
  rightClaw: 7553, // CACHE "Great Olm (Right claw)"
  fire: 7558, // CACHE "Fire", size 1: the flame wall, doused with water
};
// TABLE (client/data/monsters.js): the normal entries, "Head (Normal)" and the claws'.
export const statTypeIds = { head: 7551, leftClaw: 7552, rightClaw: 7550 };

// CACHE: the parts as drawn, locs of 5 by 8 tiles, each in a socket of the
// chamber's map (the socket is the loc of the same model without the part).
export const locIds = {
  headSocket: 29882, // "Large hole"
  headRising: 29880,
  head: 29881,
  leftSocket: 29885, // "Large rock"
  leftRising: 29883,
  leftClaw: 29884,
  rightSocket: 29888, // "Crystal structure"
  rightRising: 29886,
  rightClaw: 29887,
  crystalBomb: 29766, // "Crystal bomb"
  acidPool: 30032, // "Acid pool"
  smallCrystals: 30033, // the crystal burst's, as it is planted
  largeCrystals: 30034, // and as it bursts
  flame: 26209, // the flame wall's fire, a tile each
};

// OBS: the sequences of the locs (obj_anim), with what each is.
export const locSeqIds = {
  // The head in the first two phases: three stances (middle, its right, its
  // left), the turns between them, and an attack from each.
  head: {
    stance: { mid: 7336, right: 7337, left: 7338 },
    attack: { mid: 7345, right: 7346, left: 7347 },
    turn: { "mid>right": 7339, "right>mid": 7340, "mid>left": 7341, "left>mid": 7342, "left>right": 7343, "right>left": 7344 },
    sink: 7348, // 4 ticks after the last claw falls, and on its death
    rise: 7335,
  },
  // The head in the last phase: the same, another set.
  headFinal: {
    stance: { mid: 7374, left: 7375, right: 7376 },
    attack: { mid: 7371, left: 7372, right: 7373 },
    turn: { "mid>left": 7377, "left>mid": 7378, "left>right": 7379, "right>left": 7380, "mid>right": 7381, "right>mid": 7382 },
    sink: 7348,
    rise: 7383,
  },
  leftClaw: {
    idle: 7355,
    rise: 7354,
    burst: 7356, // crystal burst
    heal: 7357, // the healing hand (last phase)
    lightning: 7358,
    teleport: 7359,
    clench: 7360, // then held (7361) until it opens (7362)
    clenched: 7361,
    unclench: 7362,
    death: 7370,
    // OBS: with the right claw dead, another set: 7363 as it changes over (4 and 5 ticks after the right claw's
    // death), then 7365 its stance, 7366 the crystal burst and 7369 the portal. OBS: all 45 instances
    // of 7368 across 13 raids had lightning graphics (e.g. Outside cEhyuva1WCW_xiAkqWPluA, tick 3185).
    // OBS: 7364 opens a clenched claw when the right dies (TD_ZTlJc323oXp2w8tgpdA, tick 3143).
    alone: { change: 7363, unclench: 7364, idle: 7365, burst: 7366, lightning: 7368, teleport: 7369 },
  },
  rightClaw: { idle: 7351, rise: 7350, death: 7352 },
  fire: 6646, // CACHE: the Fire NPC's stance
};

export const spotAnims = {
  magic: 1339, // the head's magic orb
  ranged: 1340, // its crystal shard
  sphereMagic: 1341, // blue, "a sphere of magical power"
  sphereRanged: 1343, // green, "a sphere of accuracy and dexterity"
  sphereMelee: 1345, // red, "a sphere of aggression"
  sphereMagicBlocked: 1342, // OBS: on the player as a sphere lands, prayed against or not (17 of 17 at 6 ticks)
  sphereRangedBlocked: 1344,
  sphereMeleeBlocked: 1346,
  flameWall: 1347, // to the far ends of the two walls
  flameSpread: 1348, // OBS: from each far end back across its row
  deepBurn: 1349,
  burning: 1351, // on the player, as a burn of Deep Burn
  fallingCrystal: 1352, // the falling crystals special, from above the player
  fallingCrystalImpact: 1353,
  acid: 1354, // acid spray and acid drip
  siphon: 1355,
  lightning: 1356, // a bolt on its tile, a tile a tick
  bomb: 1357, // a crystal bomb thrown; and the crystals that fall while it sinks
  crystalImpact: 1358, // a falling crystal landing
  teleport: 1359, // the portal's tile, and the player taken
  siphonPool: 1363,
  crystalShadow: 1447, // where a falling crystal will land
  burst: 1338, // the crystal burst bursting
  bombExplosion: 40,
  exitCrystal: 1337, // OBS: as the head dies, on the crystal that blocks the way out
};

export const mapSquare = { x: 50, y: 89 }; // CACHE: region 12889
// OBS: at the foot of the rope down from the floor above (32, 22), in the antechamber south of the barrier: where he
// first comes into the room (part 1) and where he comes back down after each death (24 of 24).
export const playerStart = [32, 23];
export const roomEntryY = 34; // OBS: "As you pass through the barrier" as he steps onto row 34 (23 of 23 entries)
// CACHE: the "Mystical barrier" (29879, "Pass" and "Quick-pass"), 4 by 1 across the way in. OBS: on row 33, x 31 to 34.
export const barrier = { locId: 29879, row: 33, x: [31, 34] };
export const onBarrier = (tile) => tile[1] === barrier.row && tile[0] >= barrier.x[0] && tile[0] <= barrier.x[1];

// OBS: the NPC tiles (south-west) of the parts on each wall, and the socket
// locs' tiles (the map's: 5 by 8 turned along the wall, so 8 wide and 5 deep).
// The head faces the room: on the west wall east, on the east wall west. Its
// left claw is on its left: north on the west wall, south on the east.
export const sides = {
  west: {
    head: [22, 42], leftClaw: [23, 47], rightClaw: [22, 37],
    sockets: { head: [20, 42], leftClaw: [20, 47], rightClaw: [20, 37] }, rotation: 3,
    mouthX: 27, // OBS: its shots leave from x 27 (row 44, or 42/46 as it faces)
    leftward: 1, // the head's left is north
  },
  east: {
    head: [39, 42], leftClaw: [38, 37], rightClaw: [39, 47],
    sockets: { head: [38, 42], leftClaw: [38, 37], rightClaw: [38, 47] }, rotation: 1,
    mouthX: 38,
    leftward: -1, // its left is south
  },
};
export const headRow = 44; // OBS: the head's middle row, on both walls
export const partSize = 5; // CACHE
// OBS: the floor the player fights on, between the walls.
export const floorX = [28, 37];
export const floorY = [35, 52]; // y 34 is the doorway (x 31 to 34)

export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
export const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
export const onFloor = ([x, y]) => x >= floorX[0] && x <= floorX[1] && y >= floorY[0] && y <= floorY[1];
