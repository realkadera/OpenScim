// TzTok-Jad (https://oldschool.runescape.wiki/w/TzTok-Jad), wave 63 of the
// TzHaar Fight Cave, on his own: the wave, not the 62 before it.
//
// - He attacks every 8 ticks from up to 15 tiles, magic or ranged at even
//   odds; beside the player, melee too (up to 97), and then again 4 ticks on.
//   Magic and ranged wind up for 3 ticks and are released on the third: the
//   protection prayer up at the end of that tick decides the whole hit (up to
//   95 magic, 97 ranged). The fireball lands with its travel, the rocks 2
//   ticks after the release.
// - A player's hit that lands while he is under 150 hitpoints calls his four
//   Yt-HurKot, one in each of four corners of the cave. They walk to him and
//   heal him 5 every 4 ticks from beside him. Hit one, and it fights the player
//   instead, healing only its own kind and only below half, until the player
//   has left it behind. Healed back to full, the next hit under 150 calls them again.
//
// Sources: Roe's measured spec of TzTok-Jad (osrs-boss-simulator,
// docs/bosses/jad.md and src/content/jad/data.ts; MIT, Copyright (c) 2026 Roe;
// https://github.com/roe69/osrs-boss-simulator), from rsprox recordings on
// event worlds: its timings, ids, tiles and rules, not its damage (boosted
// players). WIKI TzTok-Jad, Yt-HurKot, TzHaar Fight Cave and its Strategies;
// TABLE both monsters' stats (client/data/monsters.js); CACHE the map square
// and the NPCs. jad.js has the numbers, each with its source.
//
// Not yet: his relocation where he cannot see the player is the engine's NPC
// walk (OBS (Roe, jad.md 7): unmeasured); which spawn tile goes with which
// rotation (the set-up chooses one, or a random one).
import { getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { faceActorToward } from "../shared/npcHelpers.js";
import { NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { npcTypeIds, mapSquare, jadSize, healerSize, jadSpawns, playerStart, healerAreas } from "./ids.js";
import {
  jadDefinition, healerDefinition, firstAttackTicks, attackRange, healerCount, attackSpeed, meleeSpeed, windupTicks,
  rangeHitAfterRelease, healEvery, healAmount,
} from "./jad.js";
import { jadKindOf, readJadTakeover } from "./takeover.js";
import { fightCavesJadLoadouts } from "./loadouts.js";

export const fightCavesJadKind = "fight_caves_jad";
export const fightCavesJadMapSquare = mapSquare;
export const jadActorId = "tztok-jad";
const healerIdPrefix = "yt-hurkot";

const jadDespawnTicks = 6; // OBS (Roe, jad.md 3.4): removed 6 ticks after his death animation (22 of 23)
const healersAfterJadTicks = 3; // OBS (Roe, jad.md 3.4): the Fight Caves' healers 3 ticks after him (550, 551)
const healerDespawnTicks = 4; // OBS (Roe, jad.md 6.3): 4 ticks after a healer's death animation (4 of 4)

export const spawnKey = "fightCavesJadSpawn";
export const healersKey = "fightCavesJadHealers";
const spawnChoices = [
  { value: "random", label: "Random" },
  { value: "centre", label: "Centre" },
  { value: "south", label: "South" },
  { value: "southWest", label: "South-west" },
  { value: "northWest", label: "North-west" },
  { value: "southEast", label: "South-east" },
];
const spawnInfo = "Where TzTok-Jad appears: one of the five tiles he has been recorded on, or a random one. Applies from your next attempt.";
const healersInfo = "Off: his Yt-HurKot never come. Applies from your next attempt.";
const defaultMechanics = { [spawnKey]: "random", [healersKey]: true };
const spawnHealersCommand = { encounter: fightCavesJadKind, type: "spawn-healers" };

class FightCavesJadEncounter {
  kind = fightCavesJadKind;
  // Kept as the run started: a change in the set-up applies from the next run.
  runStartMechanicsKeys = [spawnKey, healersKey];
  constructor(takeover = null) {
    // The recorded moment the run takes over (takeover.js), from its options: fixed for the run, not state.
    if (takeover) Object.defineProperty(this, "takeover", { value: takeover });
    this.definitions = new NpcDefinitionRegistry([
      jadDefinition.register({
        spawnHealers: (jad, context) => this.spawnHealers(jad, context),
        healersEnabled: () => this.healersEnabled,
      }),
      healerDefinition.register({
        jadOf: (_healer, world) => world.getNpc(jadActorId) ?? null,
        onHeal: (amount) => { this.jadHealed += amount; },
      }),
    ]);
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.configureRunStart(defaultMechanics);
  }
  startRun() {
    this.outcome = { phase: "active" };
    this.healerWaves = 0;
    this.jadHealed = 0; // Keep the run total after a healer despawns.
    this.healersGoneAt = null;
    if (!this.takeover) return;
    this.spawnName = this.takeover.spawnName ?? this.spawnName;
    this.jadHealed = this.takeover.jadHealed;
    this.healerWaves = this.takeover.healers.length > 0 ? 1 : 0;
  }

  // --- what the engine always calls ------------------------------------------
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return { ...defaultMechanics };
  }
  getDefaultPlayerStart() {
    return [...(this.takeover?.playerStart ?? playerStart)]; // a run that takes over: where the recording had the player
  }
  getIntroConfig() {
    return null;
  }
  getArenaConfig() {
    return { bounds: null, collisionMap: null, walkableTiles: null };
  }
  // The spawn is drawn from the run's own generator, so a replay repeats it. The NPCs may exist before the set-up is
  // known (a set-up changed at tick 0): Jad is put on his tile again.
  configureRunStart(mechanics, context) {
    this.random = createSeededRandom(this.seed);
    const choice = mechanics?.[spawnKey] ?? "random";
    const names = Object.keys(jadSpawns);
    this.spawnName = Object.hasOwn(jadSpawns, choice) ? choice : names[Math.floor(this.random() * names.length)];
    this.healersEnabled = mechanics?.[healersKey] !== false;
    this.startRun();
    const jad = context?.world.actors.get(jadActorId);
    if (!jad || this.takeover) return;
    jad.position = [...jadSpawns[this.spawnName]];
    jad.previousPosition = [...jad.position];
    jad.facing = 0;
  }
  createNpcs() {
    const hp = getMonsterHitpoints(npcTypeIds.jad); // TABLE: 250
    const position = this.takeover?.jad.position ?? jadSpawns[this.spawnName];
    const npcs = [
      jadDefinition.createActor(
        {
          id: jadActorId, kind: "npc", role: "boss", npcTypeId: npcTypeIds.jad, archetypeId: "fight_caves_jad", size: jadSize, alive: true,
          // OBS (Roe, jad.md 8): he spawns facing south.
          position: [...position], previousPosition: [...position], facing: 0, history: new Map(),
          vitals: { hp, maxHp: hp },
          formulaStats: structuredClone(getMonsterFormulaStats(npcTypeIds.jad)),
          combat: {
            attackSpeed: 8, attackRange, attackStyle: "magic", nextActionTick: firstAttackTicks, targetId: "player", lastAttackTick: null,
            animations: { idle: null, walk: null, run: null, attack: null, death: null },
          },
        },
        { pendingAttack: null, healersSpawned: false, healersSpawnedTick: null },
      ),
    ];
    return this.takeover ? this.restoreActors(npcs, this.takeover) : npcs;
  }

  // The fight as a recording had it at the tick the run takes over (takeover.js says what each field is).
  restoreActors([jad], { jad: was, healers, healersSpawned, healersSpawnedTick, playerStart: playerTile }) {
    const player = { position: playerTile, size: 1 };
    jad.vitals.hp = was.hp;
    Object.assign(jad.combat, { nextActionTick: was.nextAttackTick, lastAttackTick: was.lastAttackTick });
    if (was.style) Object.assign(jad.combat, { attackStyle: was.style, attackSpeed: was.style === "melee" ? meleeSpeed : attackSpeed });
    faceActorToward(jad, player);
    Object.assign(jadDefinition.getState(jad), {
      pendingAttack: was.pendingAttack && { ...was.pendingAttack, targetId: "player" },
      healersSpawned,
      healersSpawnedTick,
    });
    return [
      jad,
      ...healers.map(({ area, position, hp, spawnTick, fighting, nextHealTick }) => {
        const healer = this.createHealer(area, position, spawnTick, nextHealTick);
        healer.vitals.hp = hp;
        if (fighting) {
          Object.assign(healer.combat, { targetId: "player", nextActionTick: fighting.nextSwingTick, lastAttackTick: fighting.lastSwingTick });
          Object.assign(healerDefinition.getState(healer), { reachedTarget: fighting.reachedTarget, outOfReachTicks: fighting.outOfReachTicks });
        }
        faceActorToward(healer, fighting ? player : jad);
        return healer;
      }),
    ];
  }

  // OBS (Roe, jad.md 6.2): one in each of the four areas, a tile in it at random (inferred: uniform). After a full
  // heal (WIKI) only the missing ones come, an area each.
  spawnHealers(jad, context) {
    const living = new Set(this.healers(context.world).filter((npc) => npc.alive).map((npc) => healerDefinition.getState(npc).area));
    const missing = healerAreas.map((_, area) => area).filter((area) => !living.has(area)).slice(0, healerCount - living.size);
    if (missing.length === 0) return;
    this.healerWaves += 1;
    for (const area of missing) {
      const { x0, x1, y0, y1 } = healerAreas[area];
      const position = [x0 + Math.floor(context.random() * (x1 - x0 + 1)), y0 + Math.floor(context.random() * (y1 - y0 + 1))];
      context.spawnNpc(this.createHealer(area, position, context.tick, context.tick + 1)); // OBS (Roe, data.ts): its first heal is due the tick after it appears.
    }
  }
  createHealer(area, position, spawnTick, nextHealTick) {
    const hp = getMonsterHitpoints(npcTypeIds.healer); // TABLE: 60
    return healerDefinition.createActor(
      {
        id: `${healerIdPrefix}-${this.healerWaves}-${area}`, kind: "npc", role: "minion", npcTypeId: npcTypeIds.healer,
        archetypeId: "fight_caves_jad_healer", size: healerSize, alive: true, spawnTick,
        position: [...position], previousPosition: [...position], facing: 0, history: new Map(),
        vitals: { hp, maxHp: hp },
        formulaStats: structuredClone(getMonsterFormulaStats(npcTypeIds.healer)),
        combat: {
          attackSpeed: 4, attackRange: 1, attackStyle: "melee", nextActionTick: 0, targetId: null, lastAttackTick: null,
          retaliation: { mode: "standard", pending: [], lastIncomingAttackTick: null },
          animations: { idle: null, walk: null, run: null, attack: null, death: null },
        },
      },
      { area, nextHealTick, reachedTarget: false, outOfReachTicks: 0 },
    );
  }
  healers(world) {
    return world.getNpcs().filter((npc) => healerDefinition.getState(npc));
  }

  // Only what he had released as a run took the fight over: it lands as the recording has it (takeover.js).
  resolveHazards(context) {
    return (this.takeover?.landing ?? [])
      .filter(({ tick }) => tick === context.tick)
      .map(({ damage }) => ({ baseDamage: damage, attackType: "typeless", source: "TzTok-Jad", playerPosition: [...context.playerPos] }));
  }
  // After the player: dead healers taken out as their death ends, all of them once Jad has gone.
  processPostTick(context) {
    for (const healer of this.healers(context.world)) {
      const gone =
        (healer.death !== undefined && context.tick >= healer.death.killTick + healerDespawnTicks) ||
        (this.healersGoneAt !== null && context.tick >= this.healersGoneAt);
      if (gone) context.despawnNpc(healer.id);
    }
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    return [];
  }
  onNpcDefeated(defeat, context, completionOwnership) {
    if (defeat.npcId !== jadActorId) return;
    this.healersGoneAt = defeat.tick + jadDespawnTicks + healersAfterJadTicks;
    if (completionOwnership !== "encounter-owned") return;
    const healerIds = this.healers(context.world).map((npc) => npc.id);
    this.outcome = {
      phase: "resolving",
      decisiveTick: defeat.tick,
      completionTick: defeat.tick + jadDespawnTicks,
      primaryActorId: jadActorId,
      completionActorIds: [jadActorId, ...healerIds],
    };
  }
  getOutcome() {
    return this.outcome;
  }
  // The replay's markers: the healers' arrival.
  getAutoMarkers({ world }) {
    const jad = world.getNpc(jadActorId);
    const tick = jad ? jadDefinition.getState(jad)?.healersSpawnedTick : null;
    return tick === null || tick === undefined ? [] : [{ id: `healers-${tick}`, label: "Yt-HurKot" }];
  }
  // What a script reads (tools/determinism/scenarios/fight-caves-jad.mjs) and the interface shows.
  getSnapshot({ world }) {
    const jad = world?.getNpc(jadActorId);
    const state = jad ? jadDefinition.getState(jad) : null;
    return {
      kind: this.kind,
      state: {
        spawn: this.spawnName,
        healersEnabled: this.healersEnabled,
        healersSpawned: state?.healersSpawned ?? false,
        healerWaves: this.healerWaves,
        pendingAttack: state?.pendingAttack ? { style: state.pendingAttack.style, releaseTick: state.pendingAttack.releaseTick } : null,
        jadHealed: this.jadHealed,
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel(npcId) {
    return npcId === jadActorId ? "TzTok-Jad" : "Yt-HurKot";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }
  // A debug action: his healers now, whatever his hitpoints.
  executeCommand(command, context) {
    if (command?.encounter !== fightCavesJadKind || command.type !== spawnHealersCommand.type) return null;
    const jad = context.world.getNpc(jadActorId);
    if (!jad?.alive) return null;
    const state = jadDefinition.getState(jad);
    state.healersSpawned = true;
    state.healersSpawnedTick ??= context.tick;
    this.spawnHealers(jad, { ...context, random: this.random });
    return { gameEvents: [] };
  }
}

// How a run takes over a recorded fight (takeover.js): his numbers, handed to it.
export const jadTakeoverRules = {
  kind: fightCavesJadKind,
  firstAttackTicks, attackSpeed, meleeSpeed, windupTicks, rangeHitAfterRelease, healEvery, healAmount,
  healerRetaliationTicks: 2, // OBS (Roe, jad.md 6.3): its first swing 2 ticks after the hit
  hitpoints: { jad: getMonsterHitpoints(npcTypeIds.jad), healer: getMonsterHitpoints(npcTypeIds.healer) }, // TABLE: 250, 60
};

export const fightCavesJadDefinition = {
  kind: fightCavesJadKind,
  factory: (options) => new FightCavesJadEncounter(options?.takeover),
  // Taking over a recording of his wave (engine/recordingTakeover.js, takeover.js).
  recordingTakeover: {
    kindOf: (observation) => jadKindOf(observation, fightCavesJadKind),
    read: (observation, { toLocal, recording }) => readJadTakeover(observation, { toLocal, recording }, jadTakeoverRules),
  },
  descriptor: {
    kind: fightCavesJadKind,
    displayName: "TzTok-Jad",
    description: "Wave 63 of the Fight Caves: TzTok-Jad's magic, ranged and melee, a prayer switch on every release, and his four Yt-HurKot healers below 150.",
    mapSquare: fightCavesJadMapSquare,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "auto", seed: playerStart },
    victory: { title: "VICTORY", narrative: "TZTOK-JAD DEFEATED", accent: "gold" },
    isWorkInProgress: true,
    loadouts: fightCavesJadLoadouts,
  },
  controls: {
    defaultMechanicsConfig: { ...defaultMechanics },
    mechanicsToggles: [
      { key: spawnKey, label: "Jad's spawn", setup: true, choices: spawnChoices, info: spawnInfo },
      { key: healersKey, label: "Healers", setup: true, info: healersInfo },
    ],
    debugActions: [{ command: spawnHealersCommand, label: "Call his healers" }],
  },
};
export { fightCavesJadDefinition as definition };
// Just before the Inferno (100), the other TzHaar cave; 88 to 99 are free.
export const order = 95;
