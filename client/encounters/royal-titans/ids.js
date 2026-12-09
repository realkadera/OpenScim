// The Royal Titans' ids and tiles. NPC, sequence, spot animation and object
// ids are the game cache's, each named by what the recordings show it doing:
// OBS is two Encounter Recorder captures of solo kills (outside.wiki, rev 243,
// 306 and 331 ticks), CACHE the cache's own definitions. Tiles are local to the
// map square: the recordings' world tiles less 2880, 9536.

export const mapSquare = { x: 45, y: 149 }; // OBS: world 2880..2943, 9536..9599 (region 11669)

export const npcTypeIds = {
  branda: 12596, // CACHE: Branda the Fire Queen, size 3
  eldric: 14147, // CACHE: Eldric the Ice King, size 3
  brandaDefeated: 14148, // CACHE; OBS: what she turns into a tick after her death
  eldricDefeated: 14149,
  fireElemental: 14150, // CACHE: size 1
  iceElemental: 14151,
  fire: 14152, // CACHE: "Fire", option Douse: a wall's tile, what the player casts on
  icicles: 14153, // CACHE: "Icicles", option Melt
};

// OBS: each named by the moment it plays in both recordings. CACHE: the stands and walks (an NPC type's own).
export const seqIds = {
  branda: {
    idle: 11970, walk: 11972, appear: 11966, stomp: 11974, wall: 11976, summon: 11978, charge: 11981, blast: 11982, leap: 11984,
    defeated: 11990, defeatedIdle: 11991,
  },
  eldric: {
    idle: 11969, walk: 11971, appear: 11963, stomp: 11973, wall: 11975, summon: 11977, charge: 11979, blast: 11980, leap: 11983,
    defeated: 11985, defeatedIdle: 11986,
  },
  fireElemental: { idle: 11945, walk: 11946, appear: 11956, attack: 11947, explode: 11961, death: 11957 },
  iceElemental: { idle: 11948, walk: 11949, appear: 11954, attack: 11950, explode: 11959, death: 11951 },
};

// OBS. On Branda herself: her casts (Eldric's are in his animations). On tiles: the rest.
export const spotAnims = {
  brandaWall: 3212,
  brandaSummon: 3213,
  brandaCharge: 3214,
  brandaBlast: 3215,
  brandaLeap: 3216,
  brandaLand: 3217,
  stomp: 3211, // the wave over the rows a stomp strikes
  fireWallComing: 3218,
  fireWallGone: 3220,
  iciclesComing: 3221,
  iciclesGone: 3223,
  fireLanding: 3219, // where Branda lands as the second phase begins
  iceLanding: 3222,
  fireBlast: 3209,
  iceBlast: 3210,
  fireElementalAppear: 3204,
  fireElementalDeath: 3205,
  fireElementalExplode: 3207,
  iceElementalAppear: 3202,
  iceElementalDeath: 3203,
  iceElementalExplode: 3206,
};

// OBS: the objects the game places. CACHE: fire and icicles 1 x 1, the safe spot 1 x 1 ("null"; OBS: a ground decoration), lava and ice 1 x 3.
export const locIds = {
  fire: 56001,
  icicles: 56002,
  safeSpot: 56003,
  lavaWest: 55993,
  lavaEast: 55994,
  iceWest: 55998,
  iceEast: 55997,
};

export const titanSize = 3; // CACHE

// OBS: the strip the player fights on, five tiles wide; walls came on rows 27 to 36, and the titans land on
// its three rows at each end as the second phase begins, which leaves rows 28 to 34.
export const platform = { minX: 29, maxX: 33, minY: 25, maxY: 37 };
export const lateArena = { minY: 28, maxY: 34 };
export const playerStart = [31, 37]; // OBS (2 of 2): where the tunnel lets the player out

// OBS (2 of 2). Each titan's south-west tile: where it appears (beside the strip), the column it walks its side
// of the cave in, the column it stomps from, and where it lands for the second phase.
export const places = {
  branda: { start: [26, 30], awayX: 24, meleeX: 26, late: [30, 35] },
  eldric: { start: [34, 30], awayX: 36, meleeX: 34, late: [30, 25] },
};
// OBS: a titan's south-west tile was never south of 25 or north of 35 (its three rows within the strip's 25 to 37).
export const titanRows = { minY: 25, maxY: 35 };

export const onPlatform = ([x, y]) => x >= platform.minX && x <= platform.maxX && y >= platform.minY && y <= platform.maxY;
export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
export const tileKey = ([x, y]) => x + "," + y;
