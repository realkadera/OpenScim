// Verzik Vitur's sounds that are in no animation (ids.js, `sounds`): the game's server sends each on a tile, so
// here they are a rule, keyed by the type of a tick event (docs/ADDING-AN-ENCOUNTER.md, section 5, `audio`). The
// layers of all encounters hear every event: the rule answers `pass` to what is not its own. The sounds of her
// animations' frames, and of her room's nylocas and tornadoes, are in the cache with them, and the scene plays those.
import { sounds } from "./ids.js";

export const verzikAudio = {
  layerName: "verzik",
  rules: {
    inferno_visual: {
      preloadIds: [...new Set(Object.values(sounds).map(([id]) => id))],
      // What encounter.js attaches to its visual events: { id, range, position, delayCycles }.
      resolve({ verzikSounds }) {
        if (!verzikSounds?.length) return { kind: "pass" };
        return {
          kind: "play",
          sound: verzikSounds.map(({ id, range, position, delayCycles }) => ({ id, delayCycles, range, position: [...position], channel: "area" })),
        };
      },
    },
  },
};
