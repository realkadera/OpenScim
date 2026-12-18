// The Grotesque Guardians' sounds that are in no animation. The game's server sends them, so here they are rules,
// keyed by the type of a tick event (docs/ADDING-AN-ENCOUNTER.md, section 5, `audio`). The layers of all encounters
// hear every event: a rule answers `pass` to what is not its own. The sounds in the frames of the guardians'
// animations are in the cache with them, and the scene plays those.
//
// OBS 51 kills, as in encounter.js; the counts are of area sounds. Delays in cycles. Only the sounds that go with
// one event every time are here. The rest of what the recordings hold is the player's own (his weapons, food, thralls
// and spells), which are not this fight's to play.
import { dawnActorId, duskActorId, hammerSeq, pulledSeq, blindedSeq, thrownSeq, risingSeq } from "./encounter.js";
import { spotAnims } from "./ids.js";

// A rock of the rockfall, from its tile: one for each rock (589 of 589), 170, 200, 230 or 255 cycles on (135, 138,
// 159 and 157), as the rocks land 6, 7, 8 and 9 ticks on.
const rock = { id: 1021, range: 4 };
const rockDelay = (endDelayCycles) => Math.min(255, endDelayCycles - 16); // encounter.js: a rock's flight ends 6 cycles into its tick
// A vortex, from its tile: one for each of the sixteen (816 of 816), 60 cycles after it appears (976 of 976).
const vortex = { id: 1471, range: 6 };
// The prison: the same sound once as its flames stand (range 10) and once as it bursts (range 15), 51 of 51 each.
// Inferred: from its middle (the recordings place the first on no flame).
const prisonStands = { id: 1471, range: 10 };
const prisonBursts = { id: 1471, range: 15 };
// Dusk taking Dawn's essence (51 of 51, as she crumbles), and once more late in each kill (51 of 51; inferred: at
// his death, heard everywhere here as the event names no tile).
const essence = { id: 429, range: 15 };

// A hit of the player's on either guardian, 0 or not, heard everywhere (3,116 of the sound's 3,153 are on the tick
// of such a hit).
const struck = 10015;

// The player's own: the hammer's blow with its animation (119 of 119), and the pull into the prison with his (51 of
// 51), and the blinding attack's three: blinded, thrown and getting up (19 of 19 each). None names a tile.
const ofPlayer = new Map([[hammerSeq, 2567], [pulledSeq, 3201], [blindedSeq, 1472], [thrownSeq, 1629], [risingSeq, 2455]]);

// On the player with a graphic: trapped in stone (4 of 4), and knocked out by a rock (1 of 1). Neither sound is heard
// anywhere else.
const withGraphic = new Map([[spotAnims.stoneTrap, 168], [spotAnims.knockedOut, 2727]]);

const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });
const atTile = ({ id, range }, position, delayCycles = 0) => ({ id, range, position: [...position], ...(delayCycles ? { delayCycles } : {}), channel: "area" });
const middle = (tiles) => [0, 1].map((axis) => Math.round(tiles.reduce((sum, tile) => sum + tile[axis], 0) / tiles.length));
const tilesOf = (graphics, ...ids) => graphics.filter(({ spotAnimId, target }) => ids.includes(spotAnimId) && target?.kind === "tile").map(({ target }) => target.position);

export const grotesqueGuardiansAudio = {
  layerName: "grotesqueGuardians",
  rules: {
    hit_applied: {
      preloadIds: [struck],
      resolve: ({ targetId }) => play(targetId === dawnActorId || targetId === duskActorId ? [{ id: struck, channel: "sfx" }] : []),
    },
    player_special_animation: {
      preloadIds: [...ofPlayer.values()],
      resolve: ({ sequenceId }) => play(ofPlayer.has(sequenceId) ? [{ id: ofPlayer.get(sequenceId), channel: "sfx" }] : []),
    },
    inferno_visual: {
      preloadIds: [rock.id, vortex.id, essence.id, ...withGraphic.values()],
      resolve({ animations = [], projectiles = [], graphics = [] }) {
        const rocks = projectiles.filter(({ spotAnimId }) => spotAnimId === spotAnims.rock);
        const vortices = graphics.filter(({ spotAnimId }) => spotAnimId === spotAnims.vortexA || spotAnimId === spotAnims.vortexB);
        const flames = tilesOf(graphics, spotAnims.flame);
        const taken = tilesOf(graphics, spotAnims.essenceA);
        return play([
          ...graphics.filter(({ spotAnimId }) => withGraphic.has(spotAnimId)).map(({ spotAnimId }) => ({ id: withGraphic.get(spotAnimId), channel: "sfx" })),
          ...rocks.map(({ target, endDelayCycles }) => atTile(rock, target.position, rockDelay(endDelayCycles))),
          ...vortices.map(({ target, delayCycles }) => atTile(vortex, target.position, 60 + delayCycles)),
          // Fifteen flames are the prison standing; its nine inner tiles are it bursting (encounter.js).
          ...(flames.length > 9 ? [atTile(prisonStands, middle(flames))] : flames.length > 0 ? [atTile(prisonBursts, middle(flames))] : []),
          ...(taken.length > 0 ? [atTile(essence, middle(taken))] : []),
          ...(animations.some(({ actorId, clipId }) => actorId === duskActorId && clipId === "death") ? [{ id: essence.id, channel: "sfx" }] : []),
        ]);
      },
    },
  },
};
