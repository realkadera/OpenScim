// Xarth's ids and his chamber's tiles. The ids are the game cache's (CACHE) and
// the recording's (OBS (REC): outside.wiki/sendtherapy/fight/ajJJnsqeCxpOj-7OS8o8zQ,
// a raid of The Fractured Archive by four, game revision 243; Xarth is its fourth
// room, from tick 910 to 1140, "Challenge started: Xarth." at 916). The room is an
// instance of map square 65,86 (region 16726), level 0, copied unrotated: a tile
// here is the recording's world tile minus (4160, 5504).
export const npcTypeIds = {
  xarth: 16684, // CACHE "Xarth", 3 x 3, level 912
  pillarBreaking: 16686, // CACHE (size 2, model 62467); OBS (REC, 3 of 3): stands where a pillar breaks, 3 ticks
  corpse: 16687, // CACHE "Corpse", level 89; WIKI Corpse_(Xarth)
  corpseDoused: 16688, // CACHE "Corpse" (WIKI: Doused); OBS (REC, 10 of 10): a corpse a water spell struck
};

export const seqIds = {
  magic: 14984, // OBS (REC, 15 of 15): his attack of the first phase, with projectile 4034
  flameSpit: 14984, // OBS (REC, 6 of 6): the same animation raises the corpses
  ranged: 14985, // OBS (REC, 22 of 22): his attack of the second phase, with projectile 4374
  melee: 14983, // OBS (REC, 1): on a player beside him, the hit on the same tick
  bomb: 14992, // OBS (REC, 3 of 3): the fire bombs
  charge: 14989, // OBS (REC, 3 of 3): 3 ticks after the bombs, 3 before the blast
  death: 14995, // OBS (REC)
  pillarBreaking: 14997, // OBS (REC, 3 of 3)
  corpseDeath: 15003, // OBS (REC, 12 of 12)
  corpseAbsorb: 15005, // OBS (REC, 1 of 1): as it heals him
};

export const spotAnims = {
  rangedCharge: 4373, // OBS (REC, 22 of 22): on him as he fires his ranged attack
  rangedImpact: 4375, // OBS (REC, 7 of 7 read): on its target as it lands, prayed or not
  charge: 4380, // OBS (REC, 3 of 3): on him as the blast charges
  death: 4381, // OBS (REC)
  pillarBreaking: 4382, // OBS (REC, 3 of 3)
  corpseSpawn: 4383, // OBS (REC, 12 of 12): on a corpse as it rises
  corpseDeath: 4385, // OBS (REC, 12 of 12)
  corpseDeathDry: 4384, // OBS (REC, 3 kills): with 4385 on a corpse no water spell doused
  corpseAbsorb: 4386, // OBS (REC, 1 of 1): on a corpse as it heals him
  healed: 4387, // OBS (REC, 5 heals in 3 kills, never otherwise): on him as a corpse heals him
  bombTarget: 4377, // OBS (REC, 3 of 3 casts, on every player): on the player as the bombs are thrown
  bombWarning: 1446, // OBS (REC, 14 of 14): on each bomb's tile, 30 cycles on
  bombFire: 4379, // OBS (REC, 14 of 14): on each bomb's tile, 120 cycles on (as it lands)
  blast: 3310, // OBS (REC, 3 of 3): on each tile the blast reaches, ring by ring
  blastEdge: 4030, // OBS (REC, 3 of 3): on a few tiles at a shadow's edge
};

export const projectiles = {
  // OBS (REC, 15 of 15): from his middle, 470 high to 120, cycles 30 to 90, slope 0, start offset 160
  magic: { spotAnimId: 4034, start: 30, end: 90, startHeight: 470, endHeight: 120, slope: 0, startOffset: 160 },
  // OBS (REC, 12 of 12): the flame he spits to raise a corpse, the same but to the ground (50 high)
  flameSpit: { spotAnimId: 4034, start: 30, end: 90, startHeight: 470, endHeight: 50, slope: 0, startOffset: 160 },
  // OBS (REC, 22 of 22): cycles 60 to 120, 470 high to 120, slope 10, start offset 200
  ranged: { spotAnimId: 4374, start: 60, end: 120, startHeight: 470, endHeight: 120, slope: 10, startOffset: 200 },
  // OBS (REC, 14 of 14): a bomb to its tile, cycles 60 to 120, 470 high to the ground, slope 30, start offset 128
  bomb: { spotAnimId: 4378, start: 60, end: 120, startHeight: 470, endHeight: 0, slope: 30, startOffset: 128 },
};

// The map's objects. CACHE (map square 65,86) and OBS (REC): the three pillars of rubble, 2 x 2, that the
// blasts break; a broken pillar's scorched ground (OBS (REC): 29733 on its south-west tile, 3 ticks after); the fire
// of the second phase.
export const locIds = { rubble: 62712, rubbleEast: 62711, scorched: 29733, fire: 62713 };
export const fireSeq = 12005; // CACHE: the Fire's own animation
// OBS (REC, as the third blast goes off): beside each of the room's eight piles of corpses (the map's 62747 to 62761) a
// burning one appears, each its own object and animation (CACHE: the same), for the rest of the fight.
export const burningPiles = [
  { locId: 62748, tile: [31, 42], seqId: 15008 },
  { locId: 62750, tile: [40, 32], seqId: 15009 },
  { locId: 62752, tile: [31, 21], seqId: 15010 },
  { locId: 62754, tile: [20, 32], seqId: 15011 },
  { locId: 62756, tile: [20, 39], seqId: 15012 },
  { locId: 62758, tile: [40, 39], seqId: 15013 },
  { locId: 62760, tile: [40, 19], seqId: 15014 },
  { locId: 62762, tile: [19, 20], seqId: 15015 },
];

export const mapSquare = { x: 65, y: 86 }; // OBS (REC): the scene's templates
export const bossSize = 3; // CACHE
export const pillarSize = 2; // CACHE
export const bossStart = [30, 30]; // OBS (REC): his south-west tile, the whole fight (he never moves)
export const playerStart = [24, 31]; // OBS (REC): where the team stood as his first attack came, west of him
// CACHE (the map square's Rubble), OBS (REC): their south-west tiles; the order of the recording's three blasts.
export const pillars = [
  { id: "south", position: [33, 26], locId: locIds.rubble },
  { id: "east", position: [36, 32], locId: locIds.rubbleEast },
  { id: "north", position: [33, 36], locId: locIds.rubble },
];
// OBS (REC): the floor the blasts fill, 7 tiles out from his edge on every side (23 to 39); the corpses rise on its
// edge (12 of 12 on x or y = 23 or 39).
export const floorLow = 23;
export const floorHigh = 39;

export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
export const within = (position, size, [x, y]) => x >= position[0] && x < position[0] + size && y >= position[1] && y < position[1] + size;
// Edge to edge, Chebyshev: 0 under it, 1 beside it (diagonally too).
export const edgeDistance = (position, size, [x, y]) =>
  Math.max(Math.max(position[0] - x, 0, x - (position[0] + size - 1)), Math.max(position[1] - y, 0, y - (position[1] + size - 1)));
export const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
export const centreOf = (position, size = bossSize) => [position[0] + (size >> 1), position[1] + (size >> 1)];
export const onFloor = ([x, y]) => x >= floorLow && x <= floorHigh && y >= floorLow && y <= floorHigh;

// The quadrant of a tile round him: the side of him it lies most toward (OBS (REC): the first two blasts filled the
// quadrant of their target, the triangle out from one of his sides, its diagonals in it).
export const quadrantOf = ([x, y]) => {
  const dx = x - 31;
  const dy = y - 31;
  if (Math.abs(dy) >= Math.abs(dx)) return dy < 0 ? "south" : "north";
  return dx < 0 ? "west" : "east";
};
export const inQuadrant = (quadrant, [x, y]) => {
  const dx = x - 31;
  const dy = y - 31;
  if (quadrant === "south") return dy < 0 && Math.abs(dx) <= -dy;
  if (quadrant === "north") return dy > 0 && Math.abs(dx) <= dy;
  if (quadrant === "west") return dx < 0 && Math.abs(dy) <= -dx;
  return dx > 0 && Math.abs(dy) <= dx;
};

// A pillar's shadow: the tiles the blast does not reach behind it. OBS (REC, 3 blasts, 230 tiles): fitted, a ray from
// the middle of his footprint to the middle of the tile, blocked where it crosses the 2 x 2 square half a tile
// south-west of the pillar's own (5 tiles of the 230 the other way, at the shadows' edges).
export const inShadow = (pillar, [x, y]) => {
  const [px, py] = pillar;
  const x0 = px - 0.5;
  const y0 = py - 0.5;
  const ox = 31.5;
  const oy = 31.5;
  const ex = x + 0.5;
  const ey = y + 0.5;
  // The ray against the square (slab method), the part of it strictly between his middle and the tile.
  let low = 0;
  let high = 1;
  for (const [o, e, min] of [[ox, ex, x0], [oy, ey, y0]]) {
    const d = e - o;
    if (d === 0) {
      if (o <= min || o >= min + 2) return false;
      continue;
    }
    let t0 = (min - o) / d;
    let t1 = (min + 2 - o) / d;
    if (t0 > t1) [t0, t1] = [t1, t0];
    low = Math.max(low, t0);
    high = Math.min(high, t1);
    if (low >= high) return false;
  }
  return high > 0 && low < 1;
};
