// The Grotesque Guardians' ids and the roof's tiles. The ids are the game
// cache's (revision 243); OBS is 51 whole kills of one player's Outside
// recordings (format 6, revision 243, 9 December 2026), which also give the
// tiles: local to map square 26,71 (region 6727), the square the instance
// copies.
export const npcTypeIds = {
  dawn: 7852, // CACHE "Dawn", 4x4; OBS: the first phase
  dawnAway: 7853, // OBS: as she leaves, and as she comes back for the lightning (no Attack option)
  dawnBack: 7884, // OBS: the third phase
  dawnDead: 7885, // OBS: 5 ticks after her death, till Dusk has her essence
  dusk: 7851, // CACHE "Dusk", 4x4; OBS: the first phase, when nothing harms him
  duskAlone: 7882, // OBS: the second phase
  duskLightning: 7855, // CACHE 6x6; OBS: through the lightning
  duskGuard: 7883, // OBS: the third phase, when nothing harms him
  duskTurning: 7886, // OBS: from 3 ticks after Dawn's death
  duskAbsorbing: 7887, // CACHE 6x6, level 328; OBS: 9 ticks after it, through the prison
  duskFinal: 7888, // CACHE 6x6; OBS: the fourth phase
  duskDead: 7889, // OBS: 5 ticks after his death
};

export const seqIds = {
  dawnIdle: 7768, // OBS: her stand, every form
  dawnKick: 7769, // OBS: the kick
  dawnRanged: 7770, // OBS: with the two projectiles
  dawnCast: 7771, // OBS: the stone ball and the energy spheres
  dawnFlinch: 7775, // OBS: as the player attacks her, first and third phase (1,072 times, 86 recordings)
  dawnLightning: 7772, // OBS: as the vortices appear
  dawnLeave: 7773, // OBS: 3 ticks after she stops fighting
  dawnReturn: 7774, // OBS: as she comes back
  dawnDeath: 7776, // OBS: 3 ticks after her death
  dawnCrumble: 7777, // OBS: 2 ticks after that
  duskIdle: 7781, // OBS: his stand, first and third phase
  duskWalk: 7782, // OBS
  duskSwing: 7785, // OBS: his swing, first and third phase
  duskAloneIdle: 7779, // OBS: second phase
  duskAloneWalk: 7780, // OBS
  duskSlash: 7786, // OBS: his slash in the second phase (76 of 109)
  duskOtherSlash: 7788, // OBS: the other 33
  duskFlinch: 7794, // OBS: as the player attacks him in the second phase, 3 ticks or more after his own slash (171 times)
  duskBlinding: 7802, // OBS: 11 ticks into the second phase, as the first rocks' shadows appear: the blinding attack
  duskLightningIdle: 7791, // OBS: his stand through the lightning
  duskLightning: 7792, // OBS: as the vortices appear
  duskStruck: 2851, // OBS: on the tick he takes the lightning's form (60 of 60)
  duskSettle: 8758, // OBS: 9 ticks after 7792 (60 of 60)
  duskAbsorb: 7795, // OBS: 5 ticks after Dawn's death
  duskGrow: 7796, // OBS: 9 ticks after it
  duskFinalIdle: 7797, // OBS: the fourth phase
  duskFinalWalk: 7798, // OBS
  duskFinalMelee: 7800, // OBS
  duskFinalRanged: 7801, // OBS: with the two projectiles
  duskDeath: 7803, // OBS: 2 ticks after his death
  duskCrumble: 7809, // OBS: 3 ticks after that
};

export const spotAnims = {
  ranged: 1444, // OBS: Dawn's two projectiles, and Dusk's in the fourth phase
  stoneBall: 1445, // OBS: the stone ball's projectile
  stoneShadow: 1446, // OBS: on its tile as it is thrown, a flight of up to 55 cycles (44 of 44)
  stoneLongShadow: 1447, // OBS: the same for a flight of 65 cycles or more (10 of 10)
  stoneLand: 160, // OBS: on its tile as it is thrown, delayed to the end of its flight (57 of 57)
  stoneTrap: 1312, // OBS: on the player as the stone ball traps him (4 of 4)
  knockedOut: 245, // OBS: on the player, 124 up, as a rock lands right on him (1 of 1)
  rock: 1435, // OBS: a rock of the rockfall
  rockShadows: [1449, 1889, 1890, 1938], // OBS: under the rocks landing 6, 7, 8 and 9 ticks on
  vortexA: 1416, // OBS: eight of the sixteen vortices
  vortexB: 1424, // OBS: the other eight
  sphere: 1437, // OBS: an energy sphere thrown
  sphereHeal: 1441, // OBS: a sphere flying to Dawn
  sphereAbsorbed: 1442, // OBS: on Dawn as it heals her
  essenceA: 1432, // OBS: four each round the two as Dusk takes her essence
  essenceB: 1433,
  flame: 1434, // OBS: on each flame as the prison forms, and on its nine inner tiles as it bursts
};

export const locIds = {
  flame: 26209, // OBS: a flame of the prison
  // OBS: the three energy spheres are objects 31686, 31687 and 31688, one of each. CACHE: each shows one of three
  // states, "Energy Sphere" 31678, 31679 and 31680. Inferred: the three are its sizes as it grows, a third of its
  // 30 ticks each.
  spheres: [31678, 31679, 31680],
};

// OBS: every tile the player, a rock, a vortex or a sphere was on, 51 kills.
export const floor = { minX: 25, maxX: 40, minY: 23, maxY: 38 };
export const duskStart = [25, 29]; // OBS: where he appears (51 of 51)
export const dawnStart = [37, 29]; // OBS: where she appears and stays (51 of 51)
export const dawnReturn = [35, 29]; // OBS: where she comes back to (51 of 51)
export const duskLightningTile = [26, 28]; // OBS: his south-west tile through the lightning (45 of 51; in six he stood where he was)
export const duskGuardTile = [27, 29]; // OBS: where the third phase finds him
export const playerStart = [34, 38]; // OBS: beside the Cloister Bell (33,41), where six of the recordings begin

export const size = 4; // CACHE
export const largeSize = 6; // CACHE: forms 7855, 7887, 7888 and 7889

export const onFloor = ([x, y]) => x >= floor.minX && x <= floor.maxX && y >= floor.minY && y <= floor.maxY;
export const key = ([x, y]) => x + "," + y;
// Tiles between a tile and a square footprint (0 inside it).
export const distanceTo = ([x, y], [sx, sy], side) => Math.max(sx - x, x - (sx + side - 1), sy - y, y - (sy + side - 1), 0);
