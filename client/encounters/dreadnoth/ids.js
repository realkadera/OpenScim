// Dreadnoth the Jellied's ids and his room's tiles. The ids are the game cache's
// (CACHE: `node tools/cache-objects.mjs npc 16665 16666`) and the recordings'
// (OBS (REC): four full raids of The Fractured Archive by sendtherapy, game
// revision 243: outside.wiki/sendtherapy/fight/EjrQqf4kX6DKr-twvD2a9w (7 players),
// ZpDI5RpfPGUVdqCxF8WUng (6), nWRWLSQJjIUNmfMTl-R2CQ (4) and AuxPIu6dckhkFoiftM_aFA
// (4), each with a kill of Dreadnoth in its third room). The room is an instance
// of map square 65,88 (region 16728), level 0, copied unrotated: a tile here is
// the recording's world tile minus (4160, 5632).
export const npcTypeIds = {
  boss: 16665, // CACHE "Dreadnoth the Jellied", 5 x 5, stands 14776, walks 14778
  jelly: 16666, // CACHE "Jelly", 1 x 1, stands 1583, walks 1584
};

export const seqIds = {
  idle: 14776, // CACHE, OBS (REC)
  walk: 14778, // CACHE, OBS (REC)
  attack: 14779, // OBS (REC, 33 of his melee hits): his slam on those beside him
  slam: 14777, // OBS (REC, 18 of 18 special slams)
  jump: 14780, // OBS (REC, 17 of 17 enraged jumps)
  death: 14782, // OBS (REC, 4 of 4)
  jellyIdle: 1583, // CACHE
  jellyWalk: 1584, // CACHE
  jellyAttack: 1586, // OBS (REC, 489 attacks)
  jellyDeath: 1587, // OBS (REC, 127 deaths)
  jellySpawn: 15162, // OBS (REC, 104 of 104 a special's jellies; CACHE its frames are the death's, played back)
  jellyRise: 14774, // OBS (REC, 21 of 21 of those left at his death)
};

export const spotAnims = {
  blob: 4210, // OBS (REC): a blob falling on a tile where a jelly will be (CACHE: the jelly's model, 14775)
  splash: 1576, // OBS (REC): on a tile as a pool forms there, and as a blob first lands
  gel: 4211, // OBS (REC): his gelatinous projectiles (CACHE: its model 62631, 14781)
  poolShot: 4212, // OBS (REC): the enraged one that leaves a pool where it lands (CACHE: 62764)
};

// OBS (REC): a red pool is map object 62609 on its tile (101 in a raid), there to the end of the fight.
export const poolLoc = 62609;

export const mapSquare = { x: 65, y: 88 }; // OBS (REC): the scene's templates
export const bossSize = 5; // CACHE
// OBS (REC, 4 of 4): his south-west tile as the room is entered.
export const bossStart = [29, 29];
// inferred: the players came in from the west (OBS (REC): along y 31 from x 12); the solo
// player starts in the room's western mouth, in front of him.
export const playerStart = [24, 31];
// OBS (REC): where his south-west tile stood in three fights, and the players: the room's floor is
// x 24 to 38, y 24 to 38, and his south-west tile x 24 to 34, y 24 to 34.
export const floorLow = 24;
export const floorHigh = 38;

export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
export const within = (position, size, [x, y]) => x >= position[0] && x < position[0] + size && y >= position[1] && y < position[1] + size;
// Edge to edge, Chebyshev: 0 under him, 1 beside him (diagonally too).
export const edgeDistance = (position, size, [x, y]) =>
  Math.max(Math.max(position[0] - x, 0, x - (position[0] + size - 1)), Math.max(position[1] - y, 0, y - (position[1] + size - 1)));
export const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
export const centreOf = (position, size = bossSize) => [position[0] + (size >> 1), position[1] + (size >> 1)];
