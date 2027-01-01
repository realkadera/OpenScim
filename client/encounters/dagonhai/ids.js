// The Dagon'hai's ids and their room's tiles. The ids are the game cache's (CACHE:
// `node tools/cache-objects.mjs npc 16643 16644 16645 16646 16647 16648 16649 16650 16651`)
// and the recordings' (OBS (REC): outside.wiki/sendtherapy/fight/EjrQqf4kX6DKr-twvD2a9w
// (seven players), ZpDI5RpfPGUVdqCxF8WUng (six) and nWRWLSQJjIUNmfMTl-R2CQ (four), raids
// of The Fractured Archive on 2026-11-27, game revision 243; the Dagon'hai's room read
// tick by tick, from "Challenge started: The Dagon'hai." to their deaths, 240 to 283
// ticks on). The room is an instance of map square 63,87 (region 16215), level 0,
// copied unrotated: a tile here is the recording's world tile minus (4032, 5568).
export const npcTypeIds = {
  elder: 16643, // CACHE "Dagon'hai Elder", 2 x 2, stands 14581, walks 14587
  staffMonk: 16645, // CACHE "Dagon'hai Monk" (the staff, model 62593), stands 14582, walks 14588
  bookMonk: 16647, // CACHE "Dagon'hai Monk" (the book, model 62600), stands 14583, walks 14589
  // CACHE: the three as the ritual breaks, 7 hitpoints each (OBS (REC, 3 of 3): each turns into its own as it does).
  weakElder: 16644, // stands 14584, walks 14590
  weakStaffMonk: 16646, // stands 14585, walks 14591
  weakBookMonk: 16648, // stands 14586, walks 14592
  cauldron: 16649, // CACHE "Cauldron", 3 x 3, stands 14656
  imp: 16650, // CACHE "Imp", level 168, 44 hitpoints, stands 13841, walks 13844
  rift: 16651, // CACHE "Demonic rift", 1 x 1, stands 9355
};

export const seqIds = {
  elderMagic: 14597, // OBS (REC, 49 throws): the Water Surge (projectile 1459), with spot 4073 on him
  elderRanged: 14593, // OBS (REC, 43 throws): the rock (projectile 4071), with spot 4070 on him
  elderChannel: 14607, // OBS (REC, 17 of 17): "I'll ... !", the Elder's channel
  elderSuccess: 14609, // OBS (REC, 1 of 1): "Ever closer to ultimate power!", with spot 4086 on him and the surge to the cauldron
  elderRitualCast: 14604, // OBS (REC, 1 of 1): the ritual done, 6 ticks on
  elderStunned: 14611, // OBS (REC, 17 of 17): "Argh!"
  elderStunnedStand: 14584, // OBS (REC): his pose stunned (CACHE: the stand of 16644)
  elderStunnedWalk: 14590, // OBS (REC): his walk stunned (CACHE: the walk of 16644)
  staffChannel: 14612, // OBS (REC, 7 of 7)
  staffSuccess: 14614, // inferred: as the book monk's (14617 -> 14619)
  staffStunned: 14616, // OBS (REC, 7 of 7)
  staffStunnedStand: 14585, // OBS (REC): his pose stunned (CACHE: the stand of 16646)
  staffKneel: 14622, // OBS (REC): at his station, as he comes to it and as his stun ends
  staffTome: 14623, // OBS (REC, 8 of 8): "What have we here?"
  staffTomes: { zamorak: 14624, bandos: 14625, saradomin: 14626 }, // OBS (REC): the tome's empowerment, 3 ticks on
  bookChannel: 14617, // OBS (REC, 8 of 8)
  bookSuccess: 14619, // OBS (REC, 1 of 1): "Ever closer to ultimate power!"
  bookStunned: 14621, // OBS (REC, 7 of 7)
  bookStunnedStand: 14586, // OBS (REC): his pose stunned (CACHE: the stand of 16648)
  bookKneel: 14630, // OBS (REC): as the staff monk's
  bookTome: 14631, // OBS (REC, 7 of 7)
  bookTomes: { zamorak: 14632, bandos: 14633, saradomin: 14634 }, // OBS (REC): 14632, 14633; inferred: 14634, as the staff's run
  elderDeath: 14652, // OBS (REC, 3 of 3)
  staffDeath: 14653, // OBS (REC, 3 of 3)
  bookDeath: 14654, // OBS (REC, 3 of 3)
  cauldron: 14656, // CACHE, OBS (REC)
  cauldronRitual: 14678, // OBS (REC, 1 of 1): as the ritual is done
  cauldronRitualEnd: 14679, // OBS (REC, 1 of 1): a tick on, with spot 4160; it is gone 2 ticks later
  cauldronBreak: 14657, // OBS (REC, 3 of 3): as the ritual breaks; its frames' sounds 12300, 12302, 12306 (CACHE)
  impAttack: 14529, // OBS (REC)
  impDeath: 14530, // OBS (REC)
  imp: 13841, // CACHE
  rift: 9355, // CACHE
  pushed: 14531, // OBS (REC, 1 of 1): the player, pushed out of the cauldron's way
};

export const spotAnims = {
  elderMagic: 4073, // OBS (REC): on him, as he throws the Water Surge
  elderRanged: 4070, // OBS (REC): on him, as he throws the rock
  magicHit: 1460, // OBS (REC): the Water Surge's on the player as it lands (the standard spellbook's)
  rangedHit: 4072, // OBS (REC): the rock's on the player as it lands
  stunned: 3993, // OBS (REC): on each, stunned
  shield: 84, // OBS (REC, 15 of 15): on the three as the shield comes back
  // OBS (REC, 15 tomes): on the monk as he empowers it; the book monk's Saradomin inferred (unseen), the next of his run.
  tome: { staff: { zamorak: 4107, saradomin: 4108, bandos: 4109 }, book: { zamorak: 4110, saradomin: 4111, bandos: 4112 } },
  // OBS (REC): on the player who blocks, as the tome's power reaches him: Zamorak 4116, Bandos 4118, Saradomin 4117.
  blocked: { zamorak: 4116, bandos: 4118, saradomin: 4117 },
  burning: 4149, // OBS (REC): on the blocker of Zamorak's tome as he burns, and each fireball as it bursts
  fireballs: [4145, 4146, 4147], // OBS (REC): the fireballs falling, 3, 4 and 5 ticks before they burst
  shockwave: [4156, 4157, 4158, 4159], // OBS (REC): Bandos's shockwave, ring by ring (one of the four on each tile)
  saradominLight: 4063, // OBS (REC): Saradomin's blue shadows on the floor as the tome lands
  saradominLightning: 4068, // OBS (REC): the lightning on each blue shadow
  saradominYellow: 4065, // OBS (REC): his yellow shadows (each sparkles with 4069)
  cauldronRitual: 4160, // OBS (REC, 1 of 1): on the cauldron a tick after the ritual is done
  ritualCast: [4076, 4077], // OBS (REC, 1 of 1): on the Elder as he casts, the ritual done
  cauldronBurst: [4143, 4161], // OBS (REC, 3 of 3): on the cauldron as it bursts
  demonicEnergy: 4162, // OBS (REC, 3 of 3): on the player as an imp's death powers him
  saradominHeal: 4069, // OBS (REC): on the blocker of Saradomin's tome, healed
  // OBS (REC): the tiles of the tome's line, one graphic for each way it points from the cauldron to the monk:
  // south, south-west, west, north-west, north, north-east, east, south-east.
  tomeLine: [4127, 4128, 4129, 4130, 4131, 4132, 4133, 4134],
};

// OBS (REC, 42 channels): the graphic on the caster as he begins, by him and the element; one more as it succeeds
// (OBS (REC, 1 of 1): 4096 on the book monk's fire).
export const channelSpots = {
  elder: { fire: 4079, water: 4081, air: 4083, earth: 4085 },
  staff: { fire: 4087, water: 4089, air: 4091, earth: 4093 },
  book: { fire: 4095, water: 4097, air: 4099, earth: 4101 },
};
// CACHE (the standard spellbook's surges): the projectile of each element's, which a channel that succeeds throws at the
// cauldron (OBS (REC, 1 of 1): 1465, the Fire Surge's, from the book monk).
export const surgeProjectiles = { air: 1456, water: 1459, earth: 1462, fire: 1465 };

export const projectiles = {
  // OBS (REC, 110 of 110): from his middle, 60 to 150 cycles on (it lands 5 ticks after the throw), 188 high to 124,
  // slope 0, starting 80 out.
  elderMagic: { spotAnimId: 1459, startCycles: 60, endCycles: 150, startHeight: 188, endHeight: 124, slope: 0, startPos: 80 },
  elderRanged: { spotAnimId: 4071, startCycles: 60, endCycles: 150, startHeight: 188, endHeight: 124, slope: 0, startPos: 80 },
  // OBS (REC): the tome's power from the monk to its blocker, in a tick (0 to 30 cycles), 160 high to 140, slope 16.
  tome: { zamorak: 4113, bandos: 4115, saradomin: 4114 },
  // OBS (REC, 1 of 1): the Elder's cast, the ritual done: two to one tile, cycles 100 to 180, 188 high to 124, slopes 16 and 30.
  ritualCast: { spotAnimId: 4078, startCycles: 100, endCycles: 180, startHeight: 188, endHeight: 124 },
  ritualCastSlopes: [16, 30],
};

export const mapSquare = { x: 63, y: 87 }; // OBS (REC): the scene's templates
export const trioSize = 2; // CACHE
export const cauldronSize = 3; // CACHE
// OBS (REC, 3 of 3): where each stands as the fight starts, and where the cauldron does.
export const starts = { elder: [25, 31], staff: [26, 32], book: [26, 30] };
// OBS (REC, 3 of 3): the Elder walks out to here in his first 13 ticks and holds it (the recorded tanks held him there).
export const elderPlace = [33, 36];
// OBS (REC, 3 of 3): the cauldron in the middle of the room; it steps along the square below, a tile every 2 ticks.
export const cauldronStart = [31, 31];
// OBS (REC, 3 of 3): every 50 ticks from 43, a side of the square: east 3, south 2, west 3, north 2 (its south-west
// tile): 31,31 to 34,31, to 34,29, to 31,29, back to 31,31.
export const cauldronCorners = [[34, 31], [34, 29], [31, 29], [31, 31]];
// OBS (REC, 3 of 3): each monk's stations (his south-west tile), one of three in his half of the room. Each goes to one
// of his other two after his tome, and stays at his own through his channel.
export const stations = {
  staff: [[33, 38], [38, 36], [41, 31]], // the north, the north-east, the east
  book: [[26, 27], [32, 23], [38, 25]], // the south-west, the south, the south-east
};
// OBS (REC, 3 of 3): their first stations (E, Z: the staff's north; n: the east), in their first 16 ticks.
export const firstStations = { staff: [33, 38], book: [26, 27] };
// OBS (REC, 15 interludes): the rifts of each corner (their tiles), 2 of them; 3 in the fourth interlude (the third's
// tile OBS (REC) in the north-east, south-west and north-west; inferred in the south-east).
export const riftCorners = {
  northEast: [[38, 39], [36, 40], [38, 38]],
  southEast: [[42, 28], [41, 26], [42, 26]],
  southWest: [[28, 24], [30, 22], [30, 24]],
  northWest: [[25, 35], [23, 33], [24, 32]],
};
// OBS (REC, 4 interludes of the four players, the wiki's order): clockwise from the north-east or the south-east.
export const riftOrder = ["northEast", "southEast", "southWest", "northWest"];
// OBS (REC, 3 of 3): the recorder comes in from the east, through the barrier from 48,31 to 37,31 in a tick, 6 ticks
// after the start.
export const playerStart = [37, 31];

export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
export const within = (position, size, [x, y]) => x >= position[0] && x < position[0] + size && y >= position[1] && y < position[1] + size;
// Edge to edge, Chebyshev: 0 under it, 1 beside it (diagonally too).
export const edgeDistance = (position, size, [x, y]) =>
  Math.max(Math.max(position[0] - x, 0, x - (position[0] + size - 1)), Math.max(position[1] - y, 0, y - (position[1] + size - 1)));
export const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
