// Verzik Vitur's ids and her throne room's tiles.
//
// OBS is one recorded kill: SendTherapy's Theatre of Blood of 2026-11-30 (outside.wiki, Encounter Recorder format 6,
// revision 243), Entry Mode, three players of whom one died early in phase 2; Verzik's room is its ticks 1693 to
// 2342. It is the only recording of the room there is: it gives the ids, the tiles and the ticks, which the wiki
// does not tell apart by mode. The NPC ids below are Normal Mode's (WIKI, TABLE); the recording's are Entry Mode's
// (10830 to 10846), which the cache gives the same models and sequences.
// Tiles are local to map square 49,67 (region 12611): a local tile is the world one minus (3136, 4288).
export const npcTypeIds = {
  // WIKI, TABLE (client/data/monsters.js): 8369 on her throne before the fight, 8370 phase 1, 8371 leaving the
  // throne, 8372 phase 2, 8373 changing, 8374 phase 3, 8375 dying.
  phase1: 8370,
  leaving: 8371,
  phase2: 8372,
  rising: 8373,
  phase3: 8374,
  pillar: 8379, // OBS: "Supporting Pillar", the same id in Entry Mode
  // OBS: a pillar as it comes down, five tiles square, and its rubble (the same ids in Entry Mode).
  collapsing: 8377,
  rubble: 8378,
  // TABLE: the nylocas of her room. OBS (Entry 10841 to 10845): melee, ranged, magic, the purple one, the red one.
  ischyros: 8381,
  toxobolos: 8382,
  hagios: 8383,
  athanatos: 8384,
  matomenos: 8385,
  web: 8376, // CACHE: "Web"; OBS Entry 10837
  tornado: 8386, // CACHE; OBS Entry 10846
};

// OBS: the map objects the room places: a pillar (with its NPC, on the same tiles) and a web on the floor.
export const locIds = { pillar: 32687, web: 32734 };

export const sizes = { phase1: 5, phase2: 3, phase3: 7, pillar: 3, collapsing: 5, nylocas: 2, athanatos: 3, matomenos: 2 }; // OBS (the recording's NPC definitions), TABLE

// OBS: each sequence on the tick the recording has it.
export const seqIds = {
  p1Idle: 8107, // OBS: her stance on the throne
  leavingIdle: 8112, // CACHE: the stance of 8371
  p1Attack: 8109, // OBS: 2 ticks before each phase-1 projectile
  p1End: 8111, // OBS: as her shield breaks
  p2Idle: 8113, // OBS: her stance in phase 2
  p2Attack: 8114, // OBS: every phase-2 attack
  p2Reds: 8117, // OBS: as the Nylocas Matomenos come
  p2Death: 8118, // OBS: the end of phase 2
  p3Rise: 8119, // OBS: the changing form
  p3Idle: 8120, // CACHE: the stance of 8374
  p3Walk: 8121, // CACHE: the walk of 8374
  p3Melee: 8123, // OBS
  p3Ranged: 8124, // OBS: with projectile 1594
  p3Magic: 8125, // OBS: with projectile 1593, and the green ball
  p3Yellows: 8126, // OBS
  p3Webs: 8127, // OBS
  p3Death: 8128, // OBS
  // OBS: the stance each stood in. CACHE lists two sequences an NPC, its stance and its walk, in no fixed order:
  // the Athanatos's 8077 and the Matomenos's 8095 are their walks.
  stances: { ischyros: 8002, toxobolos: 7993, hagios: 7988, athanatos: 8076, matomenos: 8096, tornado: 8100 },
  walks: { ischyros: 8003, toxobolos: 7997, hagios: 7987, athanatos: 8077, matomenos: 8095 }, // OBS
  nylocasExplode: { ischyros: 8006, toxobolos: 8000, hagios: 7992 }, // OBS
  pillarFall: 8052, // OBS: the collapsing pillar
  pillarRubble: 8104, // OBS: its rubble, 4 ticks on
  athanatosSpawn: 8079, // OBS
  athanatosDeath: 8078, // OBS
  matomenosSpawn: 8098, // OBS
  matomenosDeath: 8097, // OBS
};

// OBS: each spot animation as the recording has it (projectile, graphic on a tile, or on an actor).
export const spotAnims = {
  p1Projectile: 1580, // to each player in the open, and to each pillar that hides one
  p1Hit: 1581, // on a player it hits
  bomb: 1583, // the urn, to a tile
  bombBurst: 1584, // on the tile it lands on
  lightning: 1585,
  purple: 1586, // the slow projectile that becomes the Nylocas Athanatos
  purpleBurst: 1589, // on the tile it lands on
  athanatosHeal: 1587, // from the Athanatos to her
  athanatosBurst: 1588, // its last, as it bursts
  athanatosPoisoned: 1590, // on the Athanatos as a poisoned hit lands on it
  athanatosBurstTile: 184, // on its tile as its last projectile leaves
  blood: 1591,
  bloodHit: 1592, // on the player it lands on
  p3Magic: 1593,
  p3Ranged: 1594,
  yellowPool: 1595, // on each safe tile
  yellowBlast: 1596, // to each player
  yellowSafe: 1597, // on a player a pool protected
  greenBall: 1598,
  greenBallHit: 1600,
  web: 1601, // to a tile
  tornadoHit: 1602, // on the player a tornado reaches
};

// OBS: the sounds of the room that are in no animation: the game's server sends each on a tile, heard to `range`
// tiles. (Those of the animations' frames are in the cache with them, and the scene plays those.) Each is named by
// what it came with in the recording, every time: [id, range].
export const sounds = {
  blastLands: [3887, 5], // phase 1's blast, on the player's tile or the pillar's, as it lands
  p2Attack: [1514, 10], // every attack of phase 2, on her middle
  urnBurst: [1021, 4], // on each urn's tile as it lands
  lightningCast: [1715, 7], // on her middle, 21 cycles into the cast
  lightningLands: [581, 7], // on the player it lands on
  lightningOnHer: [1583, 8], // where the ball reaches her, with 581 again
  purpleCast: [205, 7], // on her middle, 21 cycles in
  purpleLands: [360, 10], // on its tile
  crabRises: [684, 7], // the Athanatos as it lands, and each Matomenos
  athanatosHeal: [167, 6], // on the Athanatos, each heal
  athanatosBurst: [1930, 6], // on it as it bursts
  athanatosBurstLate: [3423, 8], // and 20 cycles on
  bloodCast: [106, 7], // on her middle, 21 cycles in
  greenBallLands: [1418, 8], // on the player it lands on
  tornadoHit: [860, 6], // on the player a tornado reaches
  death: [4008, 15], // where she dies
};

export const mapSquare = { x: 49, y: 67 }; // CACHE, OBS: region 12611

// OBS: the floor the players walked and the webs fell on (650 ticks): between the stands west and east (x 18, 19
// and 47, 48), the barrier south (y 14) and the steps of her throne north (y 35).
export const floor = { minX: 20, maxX: 46, minY: 15, maxY: 34 };

// OBS: the south-west tile of each form.
export const tiles = {
  phase1: [30, 35], // on her throne
  phase2: [31, 25], // the middle of the room
  phase3: [29, 23], // where she lands
  webs: [29, 21], // inferred from her middle (32, 24) as she throws them
  // OBS: the six pillars, west and east, south to north.
  pillars: [[25, 18], [25, 24], [25, 30], [37, 18], [37, 24], [37, 30]],
  // OBS: where nylocas came in (7 spawns).
  nylocasSpawns: [[41, 31], [43, 22], [21, 27], [31, 32]],
  // OBS: the two Nylocas Matomenos, east and west of her.
  matomenos: [[35, 26], [27, 26]],
  // OBS: the first two tornadoes.
  tornadoes: [[31, 29], [31, 26]],
  // OBS: where the recording's player stood as the fight began (the barrier is the row y 14, south of it).
  playerStart: [32, 19],
  secondPlayerStart: [30, 19], // inferred: beside the first
};

export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
// Edge to edge, Chebyshev: 0 under it, 1 beside it (diagonally too).
export const edgeDistance = (position, size, [x, y]) =>
  Math.max(Math.max(position[0] - x, 0, x - (position[0] + size - 1)), Math.max(position[1] - y, 0, y - (position[1] + size - 1)));
export const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
export const centreOf = (position, size) => [position[0] + (size >> 1), position[1] + (size >> 1)];
