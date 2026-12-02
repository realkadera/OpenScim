// The Dagon'hai's sounds that are in no animation (docs/ADDING-AN-ENCOUNTER.md,
// section 5, `audio`). The layers of all encounters hear every event: a rule
// answers `pass` to what is not its own.
//
// OBS (REC): the recordings of encounter.js, each sound the recorder heard set
// against what happened that tick. The tomes' empowerments (14624 to 14626 and
// 14632 to 14634), the deaths' and the cauldron's burst come with their
// animations (their frames' sounds, which the scene plays from the cache). Here
// are those the game sends of its own.
const onTile = (id, range, delayCycles = 0) => (position) => ({ id, delayCycles, range, position: [...position], channel: "area" });
const own = (id, delayCycles = 0) => ({ id, delayCycles, channel: "sfx" });
const play = (sounds) => (sounds.length > 0 ? { kind: "play", sound: sounds } : { kind: "pass" });
// OBS (REC, 42 channels): the recorder's own sound each tick of one, by its element: fire 229, earth 12317, water
// 12319, air 12320.
const channelSounds = { fire: 229, earth: 12317, water: 12319, air: 12320 };
// OBS (REC): the Elder's throw, heard by the player it is thrown at as it is thrown: the Water Surge 4030 (9 of 9), the
// rock 4025 (10 of 10).
const throwSounds = { dagonhai_magic: 4030, dagonhai_ranged: 4025 };
// OBS (REC, 6 of 6 each): as a tome's power lands: Zamorak's 12308 (the burn), Bandos's 12288 (the shockwave),
// Saradomin's 12297 120 and 150 cycles on.
const tomeSounds = { zamorak: [own(12308)], bandos: [own(12288)], saradomin: [own(12297, 120), own(12297, 150)] };

export const dagonhaiAudio = {
  layerName: "dagonhai",
  rules: {
    dagonhai_channel_tick: {
      preloadIds: Object.values(channelSounds),
      resolve: (event) => play(channelSounds[event.element] ? [own(channelSounds[event.element])] : []),
    },
    zuk_attack: {
      preloadIds: Object.values(throwSounds),
      // An imp's attack: no sound of its own found (6797, beside its hits on the recorder, is his Venator bow's).
      resolve: (event) => (throwSounds[event.attack] ? play([own(throwSounds[event.attack])]) : { kind: "pass" }),
    },
    // OBS (REC, 15 of 15): 2889 as a monk says "What have we here?".
    dagonhai_tome: { preloadIds: [2889], resolve: () => play([own(2889)]) },
    dagonhai_tome_lands: {
      preloadIds: [12308, 12288, 12297],
      resolve: (event) => play(tomeSounds[event.god] ?? []),
    },
    // OBS (REC, 9 of 10 restorations): 6657 twice as the shield comes back.
    dagonhai_shield: { preloadIds: [6657], resolve: () => play([own(6657), own(6657)]) },
    // OBS (REC, 6 of 6): 166 as Saradomin's shadows heal.
    dagonhai_shadow_heal: { preloadIds: [166], resolve: () => play([own(166)]) },
    // OBS (REC, 8 of 11 imp deaths): 536; with the power it gives the player, 2691 (3 of 3, the recorder's own).
    dagonhai_imp_death: { preloadIds: [536, 2691], resolve: (event) => play([own(536), ...(event.powered ? [own(2691)] : [])]) },
    // OBS (REC, 39 bursts): 9206 (range 3) on each fireball's tile as it bursts.
    dagonhai_fireballs: {
      preloadIds: [9206],
      resolve: (event) => play(event.tiles.map((tile) => onTile(9206, 3)(tile))),
    },
    // OBS (REC, 17 imps): 314 (range 10) on the rift's tile as an imp comes out of it.
    dagonhai_imp: {
      preloadIds: [314],
      resolve: (event) => play([onTile(314, 10)(event.tile)]),
    },
  },
};
