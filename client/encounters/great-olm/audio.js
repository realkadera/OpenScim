// The Great Olm's sounds. The game's server sends them, none is in an
// animation's frames, so here they are rules on the encounter's visual events
// (docs/ADDING-AN-ENCOUNTER.md, section 5, `audio`): by the projectiles and
// graphics an event carries, and by `olmSounds`, the encounter's own list for
// what has no graphic (the claw's specials, the head sinking, a cry).
//
// OBS: the recorder's solo raid (ids.js). Each sound came in the same tick as
// what it goes with, as often as the count says; the delays are the
// recording's, in cycles. All are heard as loud anywhere in the chamber.
import { spotAnims } from "./ids.js";

const everywhere = (id, delayCycles = 0) => ({ id, ...(delayCycles ? { delayCycles } : {}), channel: "sfx" });

// By a projectile as it is thrown.
const thrown = {
  [spotAnims.magic]: everywhere(3749, 12), // 93 of 93
  [spotAnims.ranged]: everywhere(1784, 12), // 85 of 85
  [spotAnims.sphereMagic]: everywhere(1784, 10), // as the other two (6 and 9 of them)
  [spotAnims.sphereRanged]: everywhere(1784, 10), // 6 of 6
  [spotAnims.sphereMelee]: everywhere(1784, 10), // 9 of 9
  [spotAnims.acid]: everywhere(1784, 12), // 21 of 21
  [spotAnims.flameWall]: everywhere(3750, 12), // 4 of 4
  [spotAnims.deepBurn]: everywhere(585), // 7 of 7
};
// By a graphic on a tile.
const landed = {
  [spotAnims.fallingCrystalImpact]: everywhere(3821), // 109 of 109
  [spotAnims.burst]: everywhere(3821), // 14 of 14
  [spotAnims.lightning]: everywhere(3887), // 285 of 285 bolt tiles
  [spotAnims.crystalShadow]: everywhere(1021), // 204 of 215
  [spotAnims.bombExplosion]: everywhere(1021), // 12 of 12
};
export const olmSoundIds = {
  clawSpecial: 1551, // 56 of 56 specials of the claw (7356 to 7359)
  sink: 3405, // 3 of 3, as the head sinks
  cry: 324, // 11 of 11, 12 cycles after "The Great Olm sounds a cry..."
  taken: 200, // 9 of 9, as the player is taken to the portal
  burn: 740, // 30 of 30 burns of Deep Burn (its graphic 1351 on the player), its first and last among them
  rise: 3405, // 2 of 3 rises, 15 cycles on (as the head sinks too)
};

const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });
const ids = (list) => list.map(({ id }) => id);

export const greatOlmAudio = {
  layerName: "great-olm",
  rules: {
    inferno_visual: {
      preloadIds: [...new Set([...ids(Object.values(thrown)), ...ids(Object.values(landed)), ...Object.values(olmSoundIds)])],
      // Every layer hears every event: only the Olm's own (marked `olm`) are answered here.
      resolve({ olm, projectiles = [], graphics = [], olmSounds = [] }) {
        if (!olm) return { kind: "pass" };
        const sounds = [];
        const seen = new Set();
        // One sound for each kind of thing in the event: twelve bolts or eight pools are heard once.
        const add = (sound) => {
          if (!sound || seen.has(sound.id)) return;
          seen.add(sound.id);
          sounds.push(sound);
        };
        for (const { spotAnimId } of projectiles) add(thrown[spotAnimId]);
        for (const { spotAnimId, target } of graphics) if (target?.kind === "tile") add(landed[spotAnimId]);
        if (graphics.some(({ spotAnimId, target }) => spotAnimId === spotAnims.burning && target?.kind === "actor")) add(everywhere(olmSoundIds.burn));
        for (const { id, delayCycles } of olmSounds) add(everywhere(id, delayCycles));
        return play(sounds);
      },
    },
  },
};
