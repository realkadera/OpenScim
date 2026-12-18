// The Royal Titans' sounds that are in no animation. The game's server sends them, so here they are rules, keyed by
// the type of a tick event (docs/ADDING-AN-ENCOUNTER.md, section 5, `audio`). The layers of all encounters hear every
// event: a rule answers `pass` to what is not its own. The sounds of the frames of the titans' and the elementals'
// animations (stomps, casts, leaps, the blast's charge, the elementals' attacks and explosions, the titans' kneeling)
// are in the cache with them, and the scene plays those.
//
// OBS (Encounter Recorder): the two solo kills of ids.js. Each sound is there every time what it goes with is, and
// the count is of those across both. The delays are the recorded ones, in cycles. Not here: the sound at the fight's
// start (10194, once in each), the player's own sounds, and 10117, heard in place of 10119 as one wall of icicles went.
import { brandaId, eldricId } from "./encounter.js";
import { spotAnims } from "./ids.js";

// To the player alone.
const toPlayer = (id, delayCycles = 0) => ({ id, ...(delayCycles ? { delayCycles } : {}), channel: "sfx" });
// From a tile.
const from = (id, range, position, delayCycles = 0) => ({ id, range, channel: "area", ...(delayCycles ? { delayCycles } : {}), position: [...position] });

// On each tile of a wall as it is warned of: one as it comes, one as it forms (30 of 30 tiles of fire, 25 of 25
// of icicles).
const wallComing = {
  [spotAnims.fireWallComing]: [[10147, 5], [10148, 120]],
  [spotAnims.iciclesComing]: [[10116, 5], [10118, 122]],
};
// On each tile of a wall as it goes (24 of 24 of fire; 15 of 19 of icicles, 10117 on the other 4).
const wallGone = {
  [spotAnims.fireWallGone]: [[10146, 0]],
  [spotAnims.iciclesGone]: [[10119, 4]],
};
// From the first of a call's three elementals as they appear (9 calls of fire elementals, 11 of ice).
const callSound = { [spotAnims.fireElementalAppear]: 10190, [spotAnims.iceElementalAppear]: 10172 };
// The Elemental Blast's three bursts, as the titans release it (12 of 12 blasts; one set, however many titans
// release it).
const blastSounds = [toPlayer(10155, 28), toPlayer(10155, 88), toPlayer(10155, 148)];
// A hit on a titan, of 0 too (105 of 105).
const hitSound = toPlayer(10139);

const preload = [...Object.values(wallComing), ...Object.values(wallGone)].flat().map(([id]) => id);
const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });

export const royalTitansAudio = {
  layerName: "royal-titans",
  rules: {
    inferno_visual: {
      preloadIds: [...new Set([...preload, ...Object.values(callSound), 10155])],
      resolve({ graphics = [], royalTitansCall = false, royalTitansBlast = false }) {
        const sounds = [];
        for (const { spotAnimId, target } of graphics) {
          if (target?.kind !== "tile") continue;
          for (const [id, delay] of wallComing[spotAnimId] ?? wallGone[spotAnimId] ?? []) sounds.push(from(id, 1, target.position, delay));
          if (royalTitansCall && Object.hasOwn(callSound, spotAnimId)) sounds.push(from(callSound[spotAnimId], 5, target.position));
        }
        if (royalTitansBlast) sounds.push(...blastSounds);
        return play(sounds);
      },
    },
    hit_applied: {
      preloadIds: [hitSound.id],
      resolve: ({ targetId }) => play(targetId === brandaId || targetId === eldricId ? [hitSound] : []),
    },
  },
};
