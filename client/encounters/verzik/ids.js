// Verzik Vitur's ids and her throne room's tiles.
//
// OBS is one recorded kill: SendTherapy's Theatre of Blood of 2026-11-30 (outside.wiki, Encounter Recorder format 6,
// revision 243), Entry Mode, three players of whom one died early in phase 2; Verzik's room is its ticks 1693 to
// 2342. It gives the ids, the tiles and the ticks, which the wiki does not tell apart by mode. Three more are Normal
// Mode with four players, SendTherapy's of 2026-12-07 (`nvYOabbSYtlzu366T4ABgw`, `R7kaC1GkL0dHZI8UX3ArLg`,
// `9OTfDCkCJKtNC-Krsr8Uog`; her room from their ticks 1851, 1786 and 1743): the ticks agree, and encounter.js names
// them where a number is theirs. The NPC ids below are Normal Mode's (WIKI, TABLE); the recording's are Entry Mode's
// (10830 to 10846), which the cache gives the same models and sequences.
// "18 raids" in a comment is every recording of her room read on 2026-12-08 (outside.wiki; SendTherapy, vaerric,
// frog_ntoad, im_anfoone): the four above, eleven more of Normal Mode with three or four players, one more of Entry
// Mode with three, and two of Entry Mode alone. None is Normal Mode with one player or two.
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
  p1Flinch: 8110, // OBS: as a player's attack on her starts, while she plays nothing else
  p1End: 8111, // OBS: as her shield breaks
  p2Idle: 8113, // OBS: her stance in phase 2
  p2Attack: 8114, // OBS: every phase-2 attack but the slam
  p2Slam: 8116, // OBS (18 raids): the body slam, 102 of 102
  p2Reds: 8117, // OBS: as the Nylocas Matomenos come
  p2Death: 8118, // OBS: the end of phase 2
  p3Rise: 8119, // OBS: the changing form
  p3Idle: 8120, // CACHE: the stance of 8374
  p3Walk: 8121, // CACHE: the walk of 8374
  p3Melee: 8123, // OBS
  // OBS (18 raids): 8124 comes with projectile 1594 (207 times) and 8125 with 1593 (242), and with the green ball.
  // Which is magic: the recording players pray Protect from Magic as a 1594 lands (262 of 275) and Protect from
  // Missiles as a 1593 does (299 of 321), and the only hits over half of 33 are 1594s met with the other prayer (18, 24).
  p3Magic: 8124,
  p3Ranged: 8125,
  p3Yellows: 8126, // OBS
  p3Webs: 8127, // OBS
  p3Death: 8128, // OBS
  // OBS: the stance each stood in. CACHE lists two sequences an NPC, its stance and its walk, in no fixed order:
  // the Athanatos's 8077 and the Matomenos's 8095 are their walks.
  stances: { ischyros: 8002, toxobolos: 7993, hagios: 7988, athanatos: 8076, matomenos: 8096, tornado: 8100 },
  walks: { ischyros: 8003, toxobolos: 7997, hagios: 7987, athanatos: 8077, matomenos: 8095 }, // OBS
  nylocasExplode: { ischyros: 8006, toxobolos: 8000, hagios: 7992 }, // OBS
  // OBS (5 deaths in 2 raids): a nylocas a player kills plays its own death, and is gone 2 ticks on.
  nylocasDeath: { ischyros: 8005, toxobolos: 7998, hagios: 7991 },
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
  pillarHit: 1582, // OBS (22 of 22 in 4 raids): on a pillar her blast hits, as the projectile ends
  shieldFlash: 506, // on her tile with every attack on her shield but the Dawnbringer's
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
  p3Ranged: 1593, // see seqIds.p3Ranged
  p3Magic: 1594,
  yellowPool: 1595, // on each safe tile
  yellowBlast: 1596, // to each player
  yellowSafe: 1597, // on a player a pool protected
  greenBall: 1598,
  greenBallPass: 1599, // OBS: on the player passing the ball
  greenBallHit: 1600,
  web: 1601, // to a tile
  tornadoHit: 1602, // on the player a tornado reaches
  slamStun: 245, // OBS (18 raids, 102 of 102): on the slammed player, 124 up, the tick after the slam's sequence
};

// OBS: the sounds of the room that are in no animation: the game's server sends each on a tile, heard to `range`
// tiles. (Those of the animations' frames are in the cache with them, and the scene plays those.) Each is named by
// what it came with in the recording, every time: [id, range].
export const sounds = {
  blastLands: [3887, 5], // phase 1's blast, on the player's tile or the pillar's, as it lands
  p2Attack: [1514, 10], // every attack of phase 2, on her middle
  // OBS (18 raids, 102 of 102 slams): 25 cycles into the slam's sequence, and two as the player is thrown a tick on.
  slamSwing: [1021, 10],
  slamLands: [3201, 10],
  slamThrown: [3997, 15],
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

// OBS: the floor between the barrier south (y 14) and the steps of her throne north (y 35). West and east it is the
// recording's own collision map for phases 2 and 3 (open from x 18 to x 46), and players stood on x 18 and 19 for 88
// of the 18 raids' player-ticks, on x 47 for none.
export const floor = { minX: 18, maxX: 46, minY: 15, maxY: 34 };

// OBS: the south-west tile of each form.
export const tiles = {
  phase1: [30, 35], // on her throne
  phase2: [31, 25], // the middle of the room
  phase3: [29, 23], // where she lands
  webs: [29, 21], // inferred from her middle (32, 24) as she throws them
  // OBS: the six pillars, west and east, south to north.
  pillars: [[25, 18], [25, 24], [25, 30], [37, 18], [37, 24], [37, 30]],
  // OBS (18 raids): where phase 2's nylocas came in, and all but 5 of phase 3's 49.
  nylocasSpawns: [[41, 31], [43, 22], [21, 27], [31, 32], [40, 27]],
  // OBS (Entry Mode alone, both phases): 16 of the 17 nylocas of a lone player came in here.
  loneNylocasSpawn: [31, 32],
  // OBS (18 raids): the two Nylocas Matomenos, west and east of her; a lone player's is the west one (20 of 20, Entry
  // Mode alone).
  matomenos: [[27, 26], [35, 26]],
  // OBS (5 raids read 2026-12-31): where players stand as she becomes attackable, in front of her throne and in
  // reach of her: 30,34 (7 of 9 players; the others 32,33 and 26,29, behind the pillar).
  playerStart: [30, 34],
  secondPlayerStart: [31, 34], // inferred: beside the first
  // Where the recording's player came into the room (the barrier is the row y 14, south of it): the scenarios' start.
  entrance: [32, 19],
};

export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
// Edge to edge, Chebyshev: 0 under it, 1 beside it (diagonally too).
export const edgeDistance = (position, size, [x, y]) =>
  Math.max(Math.max(position[0] - x, 0, x - (position[0] + size - 1)), Math.max(position[1] - y, 0, y - (position[1] + size - 1)));
export const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
export const centreOf = (position, size) => [position[0] + (size >> 1), position[1] + (size >> 1)];
