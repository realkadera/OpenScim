// Dreadnoth's sounds that are in no animation (docs/ADDING-AN-ENCOUNTER.md,
// section 5, `audio`). The layers of all encounters hear every event: a rule
// answers `pass` to what is not its own.
//
// OBS (REC): the recordings of encounter.js. His melee's, slam's, jump's and
// death's sounds come with their animations (their frames' sounds, which the
// scene plays from the cache); the Jellies' animations have none. Here are those
// the game sends of its own: a pool forming, his projectiles as he throws them,
// the Jellies rising, and those the recorder heard of his own fight (with no
// place): his and the Jellies' hurt, a Jelly's attack on him and its death, the
// special's slam and projectiles striking him.
import { bossActorId } from "./encounter.js";

const jellyPrefix = "dreadnoth-jelly-"; // encounter.js
const onTile = (id, range, delayCycles = 0) => (position) => ({ id, delayCycles, range, position: [...position], channel: "area" });
const everywhere = (id, delayCycles = 0) => ({ id, delayCycles, channel: "sfx" });

// OBS (REC): on the tick of a hit of the recorder's on him, 0 or not, once that tick: on every one of the 53 ticks
// where only his hits landed on him, and mostly not where other players' landed too (42 of 136), whose hits had the
// tick's one sound. Solo, every tick he is hit.
const hurt = 12370;
let hurtHeardAt = null; // the tick of the last one: once a tick
const jellyHurt = 12384; // OBS (REC, 85 of 85): on the tick of a hit of the recorder's on a Jelly
const jellyAttack = 12382; // OBS (REC, 47 of the 61 ticks a Jelly attacked the recorder): with its animation
const jellyDies = 12383; // OBS (REC, 24): as a Jelly dies
const struck = { slam: 12388, gel: 12385 }; // OBS (REC, 6 of 6 slams, 18 of 18 projectiles): as each hits him, 0 or not
// The shared rule's magic splash (application.js, coreAudioRules), which an answer here would hide: the game plays both.
const splash = 227;
const isSplash = ({ accurate, attackKind }) => accurate === false && typeof attackKind === "string" && attackKind.startsWith("magic");

const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });

export const dreadnothAudio = {
  layerName: "dreadnoth",
  rules: {
    // OBS (REC, 109 pools in a raid): 12387 on its tile, range 10.
    dreadnoth_pool: {
      preloadIds: [12387],
      resolve: (event) => play([onTile(12387, 10)(event.tile)]),
    },
    // OBS (REC, 30 throws): 12361 on his middle, range 20, as his projectiles fly.
    dreadnoth_gel: {
      preloadIds: [12361],
      resolve: (event) => play([onTile(12361, 20)(event.tile)]),
    },
    // OBS (REC, 17 landings): 12362 on the tile his pool is thrown at, range 15.
    dreadnoth_pool_shot: {
      preloadIds: [12362],
      resolve: (event) => play([onTile(12362, 15)(event.tile)]),
    },
    // OBS (REC, 3 of 3 specials): 12386, 30 cycles on, as the Jellies rise.
    dreadnoth_jellies: {
      preloadIds: [12386],
      resolve: () => play([everywhere(12386, 30)]),
    },
    dreadnoth_struck: {
      preloadIds: Object.values(struck),
      resolve: ({ by }) => play(struck[by] ? [everywhere(struck[by])] : []),
    },
    hit_applied: {
      preloadIds: [hurt, jellyHurt, splash],
      resolve(event) {
        const { targetId, targetPosition } = event;
        const own = targetId === bossActorId ? hurt : typeof targetId === "string" && targetId.startsWith(jellyPrefix) ? jellyHurt : null;
        if (own === null) return { kind: "pass" };
        const splashed = isSplash(event) && targetPosition ? [onTile(splash, 10)(targetPosition)] : [];
        if (own === hurt) {
          if (event.tick !== undefined && event.tick === hurtHeardAt) return play(splashed);
          hurtHeardAt = event.tick;
        }
        return play([everywhere(own), ...splashed]);
      },
    },
    zuk_attack: {
      preloadIds: [jellyAttack],
      resolve: ({ attack }) => play(attack === "dreadnoth_jelly" ? [everywhere(jellyAttack)] : []),
    },
    // With its death animation (OBS: the sound and 1587 on the same tick), which comes a tick or more after the kill.
    dreadnoth_jelly_death: {
      preloadIds: [jellyDies],
      resolve: () => play([everywhere(jellyDies)]),
    },
  },
};
